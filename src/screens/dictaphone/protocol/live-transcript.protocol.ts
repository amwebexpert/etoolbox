// Shared with offline-rag-app (src/features/recorder/ble-share/protocol/): keep both copies identical. habit-hooks-disable non-essential-comment

export const LIVE_TRANSCRIPT_SERVICE_UUID = "6e7a0001-5c1d-4d6b-9a3e-2f8b7c4d1e00";
export const TRANSCRIPT_CHARACTERISTIC_UUID = "6e7a0002-5c1d-4d6b-9a3e-2f8b7c4d1e00";
export const CONTROL_CHARACTERISTIC_UUID = "6e7a0003-5c1d-4d6b-9a3e-2f8b7c4d1e00";
export const INFO_CHARACTERISTIC_UUID = "6e7a0004-5c1d-4d6b-9a3e-2f8b7c4d1e00";
export const CHUNK_CHARACTERISTIC_UUID = "6e7a0005-5c1d-4d6b-9a3e-2f8b7c4d1e00";

export const LIVE_TRANSCRIPT_PROTOCOL_VERSION = 2;
export const PAIRING_CODE_LENGTH = 4;
export const MAX_PAIRING_ATTEMPTS = 3;
export const CHUNK_HEADER_LENGTH = 8;

// ATT caps a characteristic value at 512 bytes whatever the MTU; 20 is the payload of the default 23-byte MTU. habit-hooks-disable non-essential-comment
const MAX_PAYLOAD_LENGTH = 512;
const MIN_PAYLOAD_LENGTH = 20;

const EVENT_TYPE_STATE = 0x01;
const EVENT_TYPE_AUTH = 0x02;
const STATE_EVENT_LENGTH = 10;
const AUTH_EVENT_LENGTH = 3;

const CONTROL_TYPE_HELLO = 0x01;
const CONTROL_TYPE_FETCH = 0x02;

/** habit-hooks-disable non-essential-comment
 * Notified on TRANSCRIPT whenever the phone text changes: the web page compares `rev` with the last
 * text it fetched and decides itself whether to download the new version through CHUNK reads.
 */
export interface TranscriptStateEvent {
  t: "state";
  rev: number;
  byteLength: number;
  isRecording: boolean;
}

export interface AuthResultEvent {
  t: "auth";
  ok: boolean;
  attemptsLeft: number;
}

export type LiveTranscriptEvent = TranscriptStateEvent | AuthResultEvent;

interface HelloControlMessage {
  t: "hello";
  code: string;
}

// Freezes the current text on the phone; each following CHUNK read returns its next chunk. habit-hooks-disable non-essential-comment
interface FetchControlMessage {
  t: "fetch";
}

export type ControlMessage = HelloControlMessage | FetchControlMessage;

export interface TranscriptChunk {
  rev: number;
  index: number;
  count: number;
  data: Uint8Array;
}

export interface LiveTranscriptInfo {
  protocolVersion: number;
  appVersion: string;
  deviceName: string;
}

interface SplitIntoChunksArgs {
  bytes: Uint8Array;
  rev: number;
  chunkDataLength: number;
}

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

export const decodeInfo = (bytes: Uint8Array): LiveTranscriptInfo | null => {
  try {
    const parsed = JSON.parse(utf8Decode(bytes)) as Partial<LiveTranscriptInfo>;
    return typeof parsed.protocolVersion === "number" ? (parsed as LiveTranscriptInfo) : null;
  } catch {
    return null;
  }
};

const toDataView = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

export const encodeEvent = (event: LiveTranscriptEvent): Uint8Array => {
  if (event.t === "auth") {
    return Uint8Array.from([EVENT_TYPE_AUTH, event.ok ? 1 : 0, Math.max(0, Math.min(event.attemptsLeft, 0xff))]);
  }

  const bytes = new Uint8Array(STATE_EVENT_LENGTH);
  const view = toDataView(bytes);
  view.setUint8(0, EVENT_TYPE_STATE);
  view.setUint32(1, event.rev >>> 0);
  view.setUint32(5, event.byteLength >>> 0);
  view.setUint8(9, event.isRecording ? 1 : 0);
  return bytes;
};

export const decodeEvent = (bytes: Uint8Array): LiveTranscriptEvent | null => {
  const type = bytes[0];
  if (type === EVENT_TYPE_AUTH && bytes.length >= AUTH_EVENT_LENGTH) {
    return { t: "auth", ok: bytes[1] === 1, attemptsLeft: bytes[2] ?? 0 };
  }
  if (type !== EVENT_TYPE_STATE || bytes.length < STATE_EVENT_LENGTH) return null;

  const view = toDataView(bytes);
  return { t: "state", rev: view.getUint32(1), byteLength: view.getUint32(5), isRecording: view.getUint8(9) === 1 };
};

const isDigit = (byte: number): boolean => byte >= 0x30 && byte <= 0x39;

export const encodeControl = (message: ControlMessage): Uint8Array => {
  if (message.t === "fetch") return Uint8Array.from([CONTROL_TYPE_FETCH]);
  return Uint8Array.from([CONTROL_TYPE_HELLO, ...utf8Encode(message.code.slice(0, PAIRING_CODE_LENGTH))]);
};

export const decodeControl = (bytes: Uint8Array): ControlMessage | null => {
  const type = bytes[0];
  if (type === CONTROL_TYPE_FETCH && bytes.length === 1) return { t: "fetch" };
  if (type !== CONTROL_TYPE_HELLO || bytes.length !== 1 + PAIRING_CODE_LENGTH) return null;

  const digits = bytes.subarray(1);
  return digits.every(isDigit) ? { t: "hello", code: utf8Decode(digits) } : null;
};

export const computeChunkDataLength = (maxPayloadLength: number): number =>
  Math.min(Math.max(Math.floor(maxPayloadLength), MIN_PAYLOAD_LENGTH), MAX_PAYLOAD_LENGTH) - CHUNK_HEADER_LENGTH;

export const encodeChunk = ({ rev, index, count, data }: TranscriptChunk): Uint8Array => {
  const bytes = new Uint8Array(CHUNK_HEADER_LENGTH + data.length);
  const view = toDataView(bytes);
  view.setUint32(0, rev >>> 0);
  view.setUint16(4, index);
  view.setUint16(6, count);
  bytes.set(data, CHUNK_HEADER_LENGTH);
  return bytes;
};

export const decodeChunk = (bytes: Uint8Array): TranscriptChunk | null => {
  if (bytes.length < CHUNK_HEADER_LENGTH) return null;

  const view = toDataView(bytes);
  const index = view.getUint16(4);
  const count = view.getUint16(6);
  if (count === 0 || index >= count) return null;
  return { rev: view.getUint32(0), index, count, data: bytes.slice(CHUNK_HEADER_LENGTH) };
};

// Always at least one chunk, so an empty text still downloads as "count = 1, no data". habit-hooks-disable non-essential-comment
export const splitIntoChunks = ({ bytes, rev, chunkDataLength }: SplitIntoChunksArgs): Uint8Array[] => {
  const size = Math.max(1, Math.floor(chunkDataLength));
  const count = Math.max(1, Math.ceil(bytes.length / size));
  return Array.from({ length: count }, (_, index) =>
    encodeChunk({ rev, index, count, data: bytes.subarray(index * size, (index + 1) * size) })
  );
};

export const joinChunks = (chunks: TranscriptChunk[]): Uint8Array => {
  const total = chunks.reduce((sum, chunk) => sum + chunk.data.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const { data } of chunks) {
    result.set(data, offset);
    offset += data.length;
  }
  return result;
};
