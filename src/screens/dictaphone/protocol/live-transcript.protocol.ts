// Shared with offline-rag-app (src/features/recorder/ble-share/protocol/): keep both copies identical. habit-hooks-disable non-essential-comment

export const LIVE_TRANSCRIPT_SERVICE_UUID = "6e7a0001-5c1d-4d6b-9a3e-2f8b7c4d1e00";
export const TRANSCRIPT_CHARACTERISTIC_UUID = "6e7a0002-5c1d-4d6b-9a3e-2f8b7c4d1e00";
export const CONTROL_CHARACTERISTIC_UUID = "6e7a0003-5c1d-4d6b-9a3e-2f8b7c4d1e00";
export const INFO_CHARACTERISTIC_UUID = "6e7a0004-5c1d-4d6b-9a3e-2f8b7c4d1e00";

export const LIVE_TRANSCRIPT_PROTOCOL_VERSION = 1;
export const PAIRING_CODE_LENGTH = 4;
export const MAX_PAIRING_ATTEMPTS = 3;

interface SnapshotMessage {
  t: "snap";
  rev: number;
  text: string;
  caret: number;
}

export interface PatchMessage {
  t: "patch";
  rev: number;
  base: number;
  pos: number;
  del: number;
  ins: string;
  len: number;
  hash: number;
  caret: number;
}

export interface RecordingStateMessage {
  t: "state";
  isRecording: boolean;
}

export interface AuthResultMessage {
  t: "auth";
  ok: boolean;
  attemptsLeft: number;
}

export type TranscriptUpdate = SnapshotMessage | PatchMessage;
export type TranscriptMessage = TranscriptUpdate | RecordingStateMessage | AuthResultMessage;

interface HelloControlMessage {
  t: "hello";
  code: string;
}

interface ResyncControlMessage {
  t: "resync";
}

export type ControlMessage = HelloControlMessage | ResyncControlMessage;

export interface LiveTranscriptInfo {
  protocolVersion: number;
  appVersion: string;
  deviceName: string;
}

const TRANSCRIPT_MESSAGE_TYPES = new Set(["snap", "patch", "state", "auth"]);
const CONTROL_MESSAGE_TYPES = new Set(["hello", "resync"]);

export const utf8Encode = (value: string): Uint8Array => {
  const bytes: number[] = [];
  for (const char of value) {
    const codePoint = char.codePointAt(0) ?? 0;
    if (codePoint < 0x80) {
      bytes.push(codePoint);
    } else if (codePoint < 0x800) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint < 0x10000) {
      bytes.push(0xe0 | (codePoint >> 12), 0x80 | ((codePoint >> 6) & 0x3f), 0x80 | (codePoint & 0x3f));
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f)
      );
    }
  }
  return Uint8Array.from(bytes);
};

const continuation = (bytes: Uint8Array, index: number): number => (bytes[index] ?? 0) & 0x3f;

interface DecodedCodePoint {
  codePoint: number;
  byteLength: number;
}

interface DecodeCodePointArgs {
  bytes: Uint8Array;
  index: number;
}

const decodeCodePointAt = ({ bytes, index: i }: DecodeCodePointArgs): DecodedCodePoint => {
  const byte = bytes[i] ?? 0;
  if (byte < 0x80) return { codePoint: byte, byteLength: 1 };
  if (byte < 0xe0) return { codePoint: ((byte & 0x1f) << 6) | continuation(bytes, i + 1), byteLength: 2 };
  if (byte < 0xf0) {
    return {
      codePoint: ((byte & 0x0f) << 12) | (continuation(bytes, i + 1) << 6) | continuation(bytes, i + 2),
      byteLength: 3,
    };
  }
  return {
    codePoint:
      ((byte & 0x07) << 18) |
      (continuation(bytes, i + 1) << 12) |
      (continuation(bytes, i + 2) << 6) |
      continuation(bytes, i + 3),
    byteLength: 4,
  };
};

export const utf8Decode = (bytes: Uint8Array): string => {
  const codePoints: number[] = [];
  let i = 0;
  while (i < bytes.length) {
    const { codePoint, byteLength } = decodeCodePointAt({ bytes, index: i });
    codePoints.push(codePoint);
    i += byteLength;
  }

  let result = "";
  const CHUNK = 4096;
  for (let start = 0; start < codePoints.length; start += CHUNK) {
    result += String.fromCodePoint(...codePoints.slice(start, start + CHUNK));
  }
  return result;
};

export const encodeJson = (value: unknown): Uint8Array => utf8Encode(JSON.stringify(value));

const parseTyped = <T extends { t: string }>(bytes: Uint8Array, allowedTypes: Set<string>): T | null => {
  try {
    const parsed: unknown = JSON.parse(utf8Decode(bytes));
    if (typeof parsed !== "object" || parsed === null) return null;
    const type = (parsed as { t?: unknown }).t;
    return typeof type === "string" && allowedTypes.has(type) ? (parsed as T) : null;
  } catch {
    return null;
  }
};

export const decodeTranscriptMessage = (bytes: Uint8Array): TranscriptMessage | null =>
  parseTyped<TranscriptMessage>(bytes, TRANSCRIPT_MESSAGE_TYPES);

export const decodeControlMessage = (bytes: Uint8Array): ControlMessage | null =>
  parseTyped<ControlMessage>(bytes, CONTROL_MESSAGE_TYPES);

export const decodeInfo = (bytes: Uint8Array): LiveTranscriptInfo | null => {
  try {
    const parsed = JSON.parse(utf8Decode(bytes)) as Partial<LiveTranscriptInfo>;
    return typeof parsed.protocolVersion === "number" ? (parsed as LiveTranscriptInfo) : null;
  } catch {
    return null;
  }
};
