import { isNullish } from "@lichens-innovation/ts-common";

import { RECONNECT_BASE_DELAY_MS, TRANSCRIPT_FILE_PREFIX } from "./dictaphone.constants";
import type { ConnectionStatus } from "./dictaphone.types";
import { LIVE_TRANSCRIPT_PROTOCOL_VERSION, type LiveTranscriptInfo } from "./protocol/live-transcript.protocol";

const STATUS_COLORS: Record<ConnectionStatus, string> = {
  unsupported: "default",
  disconnected: "error",
  connecting: "processing",
  pairing: "warning",
  authenticating: "processing",
  streaming: "success",
  reconnecting: "warning",
};

const STATUS_LABELS: Record<ConnectionStatus, string> = {
  unsupported: "Unsupported",
  disconnected: "Disconnected",
  connecting: "Connecting",
  pairing: "Waiting for code",
  authenticating: "Authenticating",
  streaming: "Streaming",
  reconnecting: "Reconnecting",
};

export const getConnectionStatusColor = (status: ConnectionStatus): string => STATUS_COLORS[status];

export const getConnectionStatusLabel = (status: ConnectionStatus): string => STATUS_LABELS[status];

export const isSessionOpen = (status: ConnectionStatus): boolean =>
  status !== "disconnected" && status !== "unsupported" && status !== "connecting";

export const computeReconnectDelayMs = (attempt: number): number => RECONNECT_BASE_DELAY_MS * 2 ** (attempt - 1);

export const isProtocolVersionMismatch = (info: LiveTranscriptInfo | null): boolean =>
  !isNullish(info) && info.protocolVersion !== LIVE_TRANSCRIPT_PROTOCOL_VERSION;

export const dataViewToBytes = (view: DataView): Uint8Array =>
  new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();

export const isUserCancelledError = (error: unknown): boolean =>
  error instanceof DOMException && error.name === "NotFoundError";

export const hasNewerTranscript = (remoteRev: number | null, localRev: number | null): boolean =>
  !isNullish(remoteRev) && remoteRev !== localRev;

const pad = (value: number): string => String(value).padStart(2, "0");

export const buildTranscriptFileName = (date: Date): string => {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `${TRANSCRIPT_FILE_PREFIX}-${day}-${time}.txt`;
};
