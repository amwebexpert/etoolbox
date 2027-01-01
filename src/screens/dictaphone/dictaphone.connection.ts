import { getErrorMessage, isNullish } from "@lichens-innovation/ts-common";

import { logger } from "~/utils/logger";

import {
  downloadTranscript,
  type GattSession,
  isWebBluetoothSupported,
  openGattSession,
  requestPhoneDevice,
  writeControlMessage,
} from "./dictaphone.ble";
import { MAX_RECONNECT_ATTEMPTS } from "./dictaphone.constants";
import type { DictaphoneConnection, DictaphoneConnectionListeners, FetchedTranscript } from "./dictaphone.types";
import { computeReconnectDelayMs, isUserCancelledError } from "./dictaphone.utils";
import { type AuthResultEvent, type ControlMessage, decodeEvent } from "./protocol/live-transcript.protocol";

const AUTH_LOCKED_MESSAGE =
  "Too many wrong pairing codes: the phone now ignores this computer and shows a new code. Connect again to retry.";

interface ConnectionContext {
  listeners: DictaphoneConnectionListeners;
  handleGattDisconnected: () => void;
  device: BluetoothDevice | null;
  session: GattSession | null;
  gattQueue: Promise<unknown>;
  pendingCode: string | null;
  validCode: string | null;
  isReconnecting: boolean;
  reconnectAttempt: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
}

interface ContextArgs {
  ctx: ConnectionContext;
}

interface SendControlArgs extends ContextArgs {
  message: ControlMessage;
}

interface CodeArgs extends ContextArgs {
  code: string;
}

interface EventArgs extends ContextArgs {
  bytes: Uint8Array;
}

interface AuthArgs extends ContextArgs {
  result: AuthResultEvent;
}

interface RunGattArgs<T> extends ContextArgs {
  operation: () => Promise<T>;
}

interface ConnectErrorArgs extends ContextArgs {
  error: unknown;
}

interface CreateDictaphoneConnectionArgs {
  listeners: DictaphoneConnectionListeners;
}

// Web Bluetooth rejects overlapping GATT operations: every write and chunk download goes through one queue. habit-hooks-disable non-essential-comment
const runGatt = <T>({ ctx, operation }: RunGattArgs<T>): Promise<T> => {
  const result = ctx.gattQueue.then(operation);
  ctx.gattQueue = result.catch(() => undefined);
  return result;
};

const sendControl = ({ ctx, message }: SendControlArgs): void => {
  const control = ctx.session?.control;
  if (!control) return;

  runGatt({ ctx, operation: () => writeControlMessage({ control, message }) }).catch((err: unknown) =>
    logger.warn({ err, type: message.t }, "Dictaphone control write failed")
  );
};

const fetchTranscript = ({ ctx }: ContextArgs): Promise<FetchedTranscript | null> => {
  const session = ctx.session;
  if (!session) return Promise.resolve(null);
  return runGatt({ ctx, operation: () => downloadTranscript(session) });
};

const sendHello = ({ ctx, code }: CodeArgs): void => {
  if (!ctx.session) return;
  ctx.pendingCode = code;
  ctx.listeners.onStatusChange("authenticating");
  sendControl({ ctx, message: { t: "hello", code } });
};

const disposeSession = ({ ctx }: ContextArgs): void => {
  ctx.session?.dispose();
  ctx.session = null;
};

const clearReconnectTimer = ({ ctx }: ContextArgs): void => {
  if (!isNullish(ctx.reconnectTimer)) clearTimeout(ctx.reconnectTimer);
  ctx.reconnectTimer = null;
  ctx.isReconnecting = false;
};

const teardown = ({ ctx }: ContextArgs): void => {
  clearReconnectTimer({ ctx });
  const device = ctx.device;
  ctx.device = null;
  disposeSession({ ctx });
  device?.removeEventListener("gattserverdisconnected", ctx.handleGattDisconnected);
  if (device?.gatt?.connected) device.gatt.disconnect();
  ctx.listeners.onStatusChange("disconnected");
};

const handleAuth = ({ ctx, result }: AuthArgs): void => {
  ctx.listeners.onAuthResult(result);
  if (result.ok) {
    ctx.validCode = ctx.pendingCode;
    ctx.reconnectAttempt = 0;
    ctx.listeners.onStatusChange("streaming");
    return;
  }

  ctx.validCode = null;
  if (result.attemptsLeft <= 0) {
    ctx.listeners.onError(AUTH_LOCKED_MESSAGE);
    teardown({ ctx });
    return;
  }
  ctx.listeners.onStatusChange("pairing");
};

const handleEvent = ({ ctx, bytes }: EventArgs): void => {
  const event = decodeEvent(bytes);
  if (event?.t === "auth") handleAuth({ ctx, result: event });
  else if (event) ctx.listeners.onStateEvent(event);
};

const establishSession = async ({ ctx }: ContextArgs): Promise<void> => {
  const device = ctx.device;
  if (!device) return;

  const session = await openGattSession({ device, onEvent: (bytes) => handleEvent({ ctx, bytes }) });
  if (ctx.device !== device) {
    session.dispose();
    device.gatt?.disconnect();
    return;
  }

  ctx.session = session;
  ctx.listeners.onInfo(session.info);
  if (ctx.validCode) sendHello({ ctx, code: ctx.validCode });
  else ctx.listeners.onStatusChange("pairing");
};

const attemptReconnect = async ({ ctx }: ContextArgs): Promise<void> => {
  ctx.reconnectTimer = null;
  ctx.isReconnecting = true;
  try {
    await establishSession({ ctx });
    ctx.isReconnecting = false;
  } catch (err) {
    logger.warn({ err, attempt: ctx.reconnectAttempt }, "Dictaphone reconnection attempt failed");
    disposeSession({ ctx });
    if (ctx.device?.gatt?.connected) ctx.device.gatt.disconnect();
    ctx.isReconnecting = false;
    scheduleReconnect({ ctx });
  }
};

const scheduleReconnect = ({ ctx }: ContextArgs): void => {
  if (!ctx.device) return;

  ctx.reconnectAttempt += 1;
  if (ctx.reconnectAttempt > MAX_RECONNECT_ATTEMPTS) {
    ctx.listeners.onError("Connection to the phone was lost. Click “Connect to phone” to try again.");
    teardown({ ctx });
    return;
  }

  ctx.listeners.onStatusChange("reconnecting");
  ctx.listeners.onReconnectAttempt(ctx.reconnectAttempt);
  const delay = computeReconnectDelayMs(ctx.reconnectAttempt);
  ctx.reconnectTimer = setTimeout(() => void attemptReconnect({ ctx }), delay);
};

const handleGattDisconnected = ({ ctx }: ContextArgs): void => {
  disposeSession({ ctx });
  if (ctx.isReconnecting || !isNullish(ctx.reconnectTimer)) return;

  scheduleReconnect({ ctx });
};

const resetForNewDevice = ({ ctx }: ContextArgs): void => {
  if (ctx.device) teardown({ ctx });
  ctx.validCode = null;
  ctx.pendingCode = null;
  ctx.reconnectAttempt = 0;
};

const handleConnectError = ({ ctx, error }: ConnectErrorArgs): void => {
  teardown({ ctx });
  if (isUserCancelledError(error)) return;
  logger.warn({ err: error }, "Dictaphone connection failed");
  ctx.listeners.onError(`Unable to connect to the phone: ${getErrorMessage(error)}`);
};

const connect = async ({ ctx }: ContextArgs): Promise<void> => {
  if (!isWebBluetoothSupported()) {
    ctx.listeners.onStatusChange("unsupported");
    return;
  }

  resetForNewDevice({ ctx });
  ctx.listeners.onStatusChange("connecting");
  try {
    const device = await requestPhoneDevice();
    device.addEventListener("gattserverdisconnected", ctx.handleGattDisconnected);
    ctx.device = device;
    await establishSession({ ctx });
  } catch (error) {
    handleConnectError({ ctx, error });
  }
};

const disconnect = ({ ctx }: ContextArgs): void => {
  ctx.validCode = null;
  ctx.pendingCode = null;
  teardown({ ctx });
};

const createContext = ({ listeners }: CreateDictaphoneConnectionArgs): ConnectionContext => {
  const ctx: ConnectionContext = {
    listeners,
    handleGattDisconnected: () => handleGattDisconnected({ ctx }),
    device: null,
    session: null,
    gattQueue: Promise.resolve(),
    pendingCode: null,
    validCode: null,
    isReconnecting: false,
    reconnectAttempt: 0,
    reconnectTimer: null,
  };
  return ctx;
};

export const createDictaphoneConnection = (args: CreateDictaphoneConnectionArgs): DictaphoneConnection => {
  const ctx = createContext(args);

  return {
    connect: () => connect({ ctx }),
    disconnect: () => disconnect({ ctx }),
    submitCode: (code) => sendHello({ ctx, code }),
    fetchTranscript: () => fetchTranscript({ ctx }),
  };
};
