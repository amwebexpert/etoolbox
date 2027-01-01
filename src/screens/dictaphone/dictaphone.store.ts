import { createDevToolsStore } from "@sucoza/zustand-devtools-plugin";
import { create } from "zustand";

import { logger } from "~/utils/logger";

import { isWebBluetoothSupported } from "./dictaphone.ble";
import { createDictaphoneConnection } from "./dictaphone.connection";
import type { ConnectionStatus } from "./dictaphone.types";
import { hasNewerTranscript } from "./dictaphone.utils";
import type { AuthResultEvent, LiveTranscriptInfo, TranscriptStateEvent } from "./protocol/live-transcript.protocol";

interface DictaphoneState {
  status: ConnectionStatus;
  deviceInfo: LiveTranscriptInfo | null;
  transcript: string;
  localRev: number | null;
  remoteRev: number | null;
  remoteByteLength: number;
  isRecording: boolean;
  isFetching: boolean;
  isAutoFollow: boolean;
  attemptsLeft: number | null;
  reconnectAttempt: number;
  errorMessage: string | null;

  connect: () => void;
  disconnect: () => void;
  submitPairingCode: (code: string) => void;
  clearError: () => void;
  refresh: () => Promise<void>;
  setAutoFollow: (isAutoFollow: boolean) => void;

  setStatus: (status: ConnectionStatus) => void;
  setDeviceInfo: (info: LiveTranscriptInfo | null) => void;
  setAuthResult: (result: AuthResultEvent) => void;
  setReconnectAttempt: (attempt: number) => void;
  setErrorMessage: (message: string) => void;
  applyStateEvent: (event: TranscriptStateEvent) => void;
}

type DictaphoneSet = (partial: Partial<DictaphoneState>) => void;
type DictaphoneGet = () => DictaphoneState;

interface DictaphoneSliceArgs {
  set: DictaphoneSet;
  get: DictaphoneGet;
}

const INITIAL_SESSION_STATE: Pick<
  DictaphoneState,
  | "deviceInfo"
  | "transcript"
  | "localRev"
  | "remoteRev"
  | "remoteByteLength"
  | "isRecording"
  | "isFetching"
  | "attemptsLeft"
  | "reconnectAttempt"
  | "errorMessage"
> = {
  deviceInfo: null,
  transcript: "",
  localRev: null,
  remoteRev: null,
  remoteByteLength: 0,
  isRecording: false,
  isFetching: false,
  attemptsLeft: null,
  reconnectAttempt: 0,
  errorMessage: null,
};

const createListenerSlice = ({
  set,
  get,
}: DictaphoneSliceArgs): Pick<
  DictaphoneState,
  "setStatus" | "setDeviceInfo" | "setAuthResult" | "setReconnectAttempt" | "setErrorMessage" | "applyStateEvent"
> => ({
  setStatus: (status) => {
    if (get().status !== status) set({ status });
  },
  setDeviceInfo: (deviceInfo) => set({ deviceInfo }),
  setAuthResult: ({ ok, attemptsLeft }) => set({ attemptsLeft: ok ? null : attemptsLeft }),
  setReconnectAttempt: (reconnectAttempt) => set({ reconnectAttempt }),
  setErrorMessage: (errorMessage) => set({ errorMessage }),
  applyStateEvent: ({ rev, byteLength, isRecording }) => {
    set({ remoteRev: rev, remoteByteLength: byteLength, isRecording });
    if (get().isAutoFollow) void get().refresh();
  },
});

const connection = createDictaphoneConnection({
  listeners: {
    onStatusChange: (status) => useDictaphoneStore.getState().setStatus(status),
    onInfo: (info) => useDictaphoneStore.getState().setDeviceInfo(info),
    onAuthResult: (result) => useDictaphoneStore.getState().setAuthResult(result),
    onStateEvent: (event) => useDictaphoneStore.getState().applyStateEvent(event),
    onReconnectAttempt: (attempt) => useDictaphoneStore.getState().setReconnectAttempt(attempt),
    onError: (message) => useDictaphoneStore.getState().setErrorMessage(message),
  },
});

// One download at a time; in auto-follow mode, keep downloading while the phone moved on during the last one. habit-hooks-disable non-essential-comment
const downloadLatest = async ({ set, get }: DictaphoneSliceArgs): Promise<void> => {
  let hasProgressed = true;
  while (hasProgressed) {
    const fetched = await connection.fetchTranscript();
    hasProgressed = !!fetched && fetched.rev !== get().localRev;
    if (fetched) set({ transcript: fetched.text, localRev: fetched.rev });

    const { isAutoFollow, remoteRev, localRev } = get();
    hasProgressed = hasProgressed && isAutoFollow && hasNewerTranscript(remoteRev, localRev);
  }
};

const refresh = async ({ set, get }: DictaphoneSliceArgs): Promise<void> => {
  const { isFetching, status } = get();
  if (isFetching || status !== "streaming") return;

  set({ isFetching: true });
  try {
    await downloadLatest({ set, get });
  } catch (err: unknown) {
    logger.warn({ err }, "Dictaphone transcript download failed");
  } finally {
    set({ isFetching: false });
  }
};

const createActionsSlice = ({
  set,
  get,
}: DictaphoneSliceArgs): Pick<
  DictaphoneState,
  "connect" | "disconnect" | "submitPairingCode" | "clearError" | "refresh" | "setAutoFollow"
> => ({
  connect: () => {
    set({ ...INITIAL_SESSION_STATE });
    void connection.connect();
  },
  disconnect: () => connection.disconnect(),
  submitPairingCode: (code) => connection.submitCode(code),
  clearError: () => set({ errorMessage: null }),
  refresh: () => refresh({ set, get }),
  setAutoFollow: (isAutoFollow) => {
    set({ isAutoFollow });
    const { remoteRev, localRev } = get();
    if (isAutoFollow && hasNewerTranscript(remoteRev, localRev)) void refresh({ set, get });
  },
});

const stateCreator = (set: DictaphoneSet, get: DictaphoneGet): DictaphoneState => ({
  status: isWebBluetoothSupported() ? "disconnected" : "unsupported",
  isAutoFollow: true,
  ...INITIAL_SESSION_STATE,

  ...createListenerSlice({ set, get }),
  ...createActionsSlice({ set, get }),
});

const STORE_NAME = "etoolbox-dictaphone";

export const useDictaphoneStore = createDevToolsStore(STORE_NAME, () => create<DictaphoneState>()(stateCreator));

export const useDictaphoneDisconnect = () => useDictaphoneStore((state) => state.disconnect);

export const useHasNewerTranscript = () =>
  useDictaphoneStore((state) => hasNewerTranscript(state.remoteRev, state.localRev));
