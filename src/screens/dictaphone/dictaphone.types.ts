import type { AuthResultEvent, LiveTranscriptInfo, TranscriptStateEvent } from "./protocol/live-transcript.protocol";

export type ConnectionStatus =
  "unsupported" | "disconnected" | "connecting" | "pairing" | "authenticating" | "streaming" | "reconnecting";

export interface FetchedTranscript {
  rev: number;
  text: string;
}

export interface DictaphoneConnectionListeners {
  onStatusChange: (status: ConnectionStatus) => void;
  onInfo: (info: LiveTranscriptInfo | null) => void;
  onAuthResult: (result: AuthResultEvent) => void;
  onStateEvent: (event: TranscriptStateEvent) => void;
  onReconnectAttempt: (attempt: number) => void;
  onError: (message: string) => void;
}

export interface DictaphoneConnection {
  connect: () => Promise<void>;
  disconnect: () => void;
  submitCode: (code: string) => void;
  fetchTranscript: () => Promise<FetchedTranscript | null>;
}
