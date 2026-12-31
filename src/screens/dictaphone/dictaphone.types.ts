import type {
  AuthResultMessage,
  LiveTranscriptInfo,
  RecordingStateMessage,
  TranscriptUpdate,
} from "./protocol/live-transcript.protocol";

export type ConnectionStatus =
  "unsupported" | "disconnected" | "connecting" | "pairing" | "authenticating" | "streaming" | "reconnecting";

export type TranscriptStreamMessage = TranscriptUpdate | RecordingStateMessage;

export interface TextRange {
  start: number;
  end: number;
}

export interface DictaphoneConnectionListeners {
  onStatusChange: (status: ConnectionStatus) => void;
  onInfo: (info: LiveTranscriptInfo | null) => void;
  onAuthResult: (result: AuthResultMessage) => void;
  onTranscriptMessage: (message: TranscriptStreamMessage) => void;
  onReconnectAttempt: (attempt: number) => void;
  onError: (message: string) => void;
}

export interface DictaphoneConnection {
  connect: () => Promise<void>;
  disconnect: () => void;
  submitCode: (code: string) => void;
  requestResync: () => void;
}
