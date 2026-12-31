import { getErrorMessage, isNullish } from "@lichens-innovation/ts-common";

import { logger } from "~/utils/logger";

import {
  type GattSession,
  isWebBluetoothSupported,
  openGattSession,
  requestPhoneDevice,
  writeControlMessage,
} from "./dictaphone.ble";
import { MAX_RECONNECT_ATTEMPTS, RESYNC_THROTTLE_MS } from "./dictaphone.constants";
import type { DictaphoneConnection, DictaphoneConnectionListeners } from "./dictaphone.types";
import { computeReconnectDelayMs, isUserCancelledError } from "./dictaphone.utils";
import { createFrameReassembler, type FrameReassembler, nextMessageSeq } from "./protocol/live-transcript.framing";
import {
  type AuthResultMessage,
  type ControlMessage,
  decodeTranscriptMessage,
} from "./protocol/live-transcript.protocol";

interface ConnectionContext {
  listeners: DictaphoneConnectionListeners;
  reassembler: FrameReassembler;
  handleGattDisconnected: () => void;
  device: BluetoothDevice | null;
  session: GattSession | null;
  writeQueue: Promise<void>;
  messageSeq: number;
  pendingCode: string | null;
  validCode: string | null;
  isAuthLocked: boolean;
  isReconnecting: boolean;
  reconnectAttempt: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  lastResyncAt: number;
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

interface FrameArgs extends ContextArgs {
  frame: Uint8Array;
}

interface AuthArgs extends ContextArgs {
  result: AuthResultMessage;
}

interface ConnectErrorArgs extends ContextArgs {
  error: unknown;
}

interface CreateDictaphoneConnectionArgs {
  listeners: DictaphoneConnectionListeners;
}

const sendControl = ({ ctx, message }: SendControlArgs): void => {
  const control = ctx.session?.control;
  if (!control) return;

  const messageSeq = ctx.messageSeq;
  ctx.messageSeq = nextMessageSeq(messageSeq);
  ctx.writeQueue = ctx.writeQueue
    .then(() => writeControlMessage({ control, message, messageSeq }))
    .catch((err: unknown) => logger.warn({ err, type: message.t }, "Dictaphone control write failed"));
};

const requestResync = ({ ctx }: ContextArgs): void => {
  const now = Date.now();
  if (now - ctx.lastResyncAt < RESYNC_THROTTLE_MS) return;
  ctx.lastResyncAt = now;
  sendControl({ ctx, message: { t: "resync" } });
};

const sendHello = ({ ctx, code }: CodeArgs): void => {
  if (!ctx.session) return;
  ctx.pendingCode = code;
  ctx.listeners.onStatusChange("authenticating");
  sendControl({ ctx, message: { t: "hello", code } });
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
  ctx.isAuthLocked = result.attemptsLeft <= 0;
  ctx.listeners.onStatusChange("pairing");
};

const handleFrame = ({ ctx, frame }: FrameArgs): void => {
  const { message, isCorrupted } = ctx.reassembler.push(frame);
  const decoded = message ? decodeTranscriptMessage(message) : null;

  if (decoded?.t === "auth") handleAuth({ ctx, result: decoded });
  else if (decoded) ctx.listeners.onTranscriptMessage(decoded);

  const isUndecodable = !isNullish(message) && isNullish(decoded);
  if (isCorrupted || isUndecodable) requestResync({ ctx });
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

const establishSession = async ({ ctx }: ContextArgs): Promise<void> => {
  const device = ctx.device;
  if (!device) return;

  ctx.reassembler.reset();
  const session = await openGattSession({ device, onFrame: (frame) => handleFrame({ ctx, frame }) });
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

  if (ctx.isAuthLocked) {
    ctx.listeners.onError("Too many wrong pairing codes: the phone closed the connection.");
    teardown({ ctx });
    return;
  }

  scheduleReconnect({ ctx });
};

const resetForNewDevice = ({ ctx }: ContextArgs): void => {
  if (ctx.device) teardown({ ctx });
  ctx.validCode = null;
  ctx.pendingCode = null;
  ctx.isAuthLocked = false;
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
    reassembler: createFrameReassembler(),
    handleGattDisconnected: () => handleGattDisconnected({ ctx }),
    device: null,
    session: null,
    writeQueue: Promise.resolve(),
    messageSeq: 0,
    pendingCode: null,
    validCode: null,
    isAuthLocked: false,
    isReconnecting: false,
    reconnectAttempt: 0,
    reconnectTimer: null,
    lastResyncAt: 0,
  };
  return ctx;
};

export const createDictaphoneConnection = (args: CreateDictaphoneConnectionArgs): DictaphoneConnection => {
  const ctx = createContext(args);

  return {
    connect: () => connect({ ctx }),
    disconnect: () => disconnect({ ctx }),
    submitCode: (code) => sendHello({ ctx, code }),
    requestResync: () => requestResync({ ctx }),
  };
};
