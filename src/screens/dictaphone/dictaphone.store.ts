import { createDevToolsStore } from "@sucoza/zustand-devtools-plugin";
import { create } from "zustand";

import { isWebBluetoothSupported } from "./dictaphone.ble";
import { createDictaphoneConnection } from "./dictaphone.connection";
import type { ConnectionStatus, TextRange, TranscriptStreamMessage } from "./dictaphone.types";
import { computeChangedRange } from "./dictaphone.utils";
import { INITIAL_TRANSCRIPT_STATE, reduceTranscript, type TranscriptState } from "./protocol/live-transcript.diff";
import type { AuthResultMessage, LiveTranscriptInfo } from "./protocol/live-transcript.protocol";

interface DictaphoneState {
  status: ConnectionStatus;
  deviceInfo: LiveTranscriptInfo | null;
  transcript: TranscriptState;
  lastChange: TextRange | null;
  updateCount: number;
  attemptsLeft: number | null;
  reconnectAttempt: number;
  errorMessage: string | null;

  connect: () => void;
  disconnect: () => void;
  submitPairingCode: (code: string) => void;
  clearError: () => void;

  setStatus: (status: ConnectionStatus) => void;
  setDeviceInfo: (info: LiveTranscriptInfo | null) => void;
  setAuthResult: (result: AuthResultMessage) => void;
  setReconnectAttempt: (attempt: number) => void;
  setErrorMessage: (message: string) => void;
  applyTranscriptMessage: (message: TranscriptStreamMessage) => boolean;
}

type DictaphoneSet = (partial: Partial<DictaphoneState>) => void;
type DictaphoneGet = () => DictaphoneState;

interface DictaphoneSliceArgs {
  set: DictaphoneSet;
  get: DictaphoneGet;
}

const INITIAL_SESSION_STATE: Pick<
  DictaphoneState,
  "deviceInfo" | "transcript" | "lastChange" | "updateCount" | "attemptsLeft" | "reconnectAttempt" | "errorMessage"
> = {
  deviceInfo: null,
  transcript: INITIAL_TRANSCRIPT_STATE,
  lastChange: null,
  updateCount: 0,
  attemptsLeft: null,
  reconnectAttempt: 0,
  errorMessage: null,
};

const createListenerSlice = ({
  set,
  get,
}: DictaphoneSliceArgs): Pick<
  DictaphoneState,
  "setStatus" | "setDeviceInfo" | "setAuthResult" | "setReconnectAttempt" | "setErrorMessage" | "applyTranscriptMessage"
> => ({
  setStatus: (status) => {
    if (get().status !== status) set({ status });
  },
  setDeviceInfo: (deviceInfo) => set({ deviceInfo }),
  setAuthResult: ({ ok, attemptsLeft }) => set({ attemptsLeft: ok ? null : attemptsLeft }),
  setReconnectAttempt: (reconnectAttempt) => set({ reconnectAttempt }),
  setErrorMessage: (errorMessage) => set({ errorMessage }),
  applyTranscriptMessage: (message) => {
    const { transcript: prev, updateCount } = get();
    const { state: transcript, needsResync } = reduceTranscript({ state: prev, message });
    const lastChange = computeChangedRange({ prevText: prev.text, nextText: transcript.text, message });
    if (lastChange) set({ transcript, lastChange, updateCount: updateCount + 1 });
    else set({ transcript });
    return needsResync;
  },
});

const connection = createDictaphoneConnection({
  listeners: {
    onStatusChange: (status) => useDictaphoneStore.getState().setStatus(status),
    onInfo: (info) => useDictaphoneStore.getState().setDeviceInfo(info),
    onAuthResult: (result) => useDictaphoneStore.getState().setAuthResult(result),
    onReconnectAttempt: (attempt) => useDictaphoneStore.getState().setReconnectAttempt(attempt),
    onError: (message) => useDictaphoneStore.getState().setErrorMessage(message),
    onTranscriptMessage: (message) => {
      const needsResync = useDictaphoneStore.getState().applyTranscriptMessage(message);
      if (needsResync) connection.requestResync();
    },
  },
});

const createActionsSlice = ({
  set,
}: DictaphoneSliceArgs): Pick<DictaphoneState, "connect" | "disconnect" | "submitPairingCode" | "clearError"> => ({
  connect: () => {
    set({ ...INITIAL_SESSION_STATE });
    void connection.connect();
  },
  disconnect: () => connection.disconnect(),
  submitPairingCode: (code) => connection.submitCode(code),
  clearError: () => set({ errorMessage: null }),
});

const stateCreator = (set: DictaphoneSet, get: DictaphoneGet): DictaphoneState => ({
  status: isWebBluetoothSupported() ? "disconnected" : "unsupported",
  ...INITIAL_SESSION_STATE,

  ...createListenerSlice({ set, get }),
  ...createActionsSlice({ set, get }),
});

const STORE_NAME = "etoolbox-dictaphone";

export const useDictaphoneStore = createDevToolsStore(STORE_NAME, () => create<DictaphoneState>()(stateCreator));

export const useDictaphoneDisconnect = () => useDictaphoneStore((state) => state.disconnect);
