import { describe, expect, it } from "vitest";

import {
  CHUNK_HEADER_LENGTH,
  computeChunkDataLength,
  decodeChunk,
  decodeControl,
  decodeEvent,
  encodeChunk,
  encodeControl,
  encodeEvent,
  joinChunks,
  type LiveTranscriptEvent,
  splitIntoChunks,
  type TranscriptChunk,
  utf8Decode,
  utf8Encode,
} from "./live-transcript.protocol";

interface ChunkRoundTripArgs {
  text: string;
  chunkDataLength: number;
}

const chunkRoundTrip = ({ text, chunkDataLength }: ChunkRoundTripArgs): string => {
  const frames = splitIntoChunks({ bytes: utf8Encode(text), rev: 7, chunkDataLength });
  const chunks = frames.map((frame) => decodeChunk(frame)).filter((chunk): chunk is TranscriptChunk => !!chunk);
  return utf8Decode(joinChunks(chunks));
};

const LONG_TEXT = "Bonjour, ça a été une très longue dictée 😀. ".repeat(200);

describe("live-transcript", () => {
  describe("utf8", () => {
    it.each(["", "Bonjour", "Ça a été", "a😀b", "ligne\nsuivante"])("round-trips %j", (text: string) => {
      expect(utf8Decode(utf8Encode(text))).toBe(text);
    });
  });

  describe("events", () => {
    it.each<LiveTranscriptEvent>([
      { t: "state", rev: 1, byteLength: 0, isRecording: false },
      { t: "state", rev: 4_000_000_000, byteLength: 123_456, isRecording: true },
      { t: "auth", ok: true, attemptsLeft: 3 },
      { t: "auth", ok: false, attemptsLeft: 0 },
    ])("round-trips %j", (event) => {
      expect(decodeEvent(encodeEvent(event))).toEqual(event);
    });

    it("fits every event in the default 20-byte payload", () => {
      expect(encodeEvent({ t: "state", rev: 1, byteLength: 1, isRecording: true }).length).toBeLessThanOrEqual(20);
      expect(encodeEvent({ t: "auth", ok: true, attemptsLeft: 3 }).length).toBeLessThanOrEqual(20);
    });

    it("rejects unknown or truncated events", () => {
      expect(decodeEvent(Uint8Array.from([0x09]))).toBeNull();
      expect(decodeEvent(Uint8Array.from([0x01, 0, 0]))).toBeNull();
      expect(decodeEvent(new Uint8Array())).toBeNull();
    });
  });

  describe("control", () => {
    it("round-trips hello and fetch", () => {
      expect(decodeControl(encodeControl({ t: "hello", code: "0427" }))).toEqual({ t: "hello", code: "0427" });
      expect(decodeControl(encodeControl({ t: "fetch" }))).toEqual({ t: "fetch" });
    });

    it("rejects malformed pairing codes", () => {
      expect(decodeControl(encodeControl({ t: "hello", code: "12" }))).toBeNull();
      expect(decodeControl(encodeControl({ t: "hello", code: "12ab" }))).toBeNull();
      expect(decodeControl(Uint8Array.from([0x07]))).toBeNull();
    });
  });

  describe("chunks", () => {
    it.each`
      label                  | text                   | chunkDataLength
      ${"empty text"}        | ${""}                  | ${12}
      ${"single chunk"}      | ${"Bonjour"}           | ${12}
      ${"exact boundary"}    | ${"abcdefghijkl"}      | ${12}
      ${"accents split"}     | ${"Ça a été très été"} | ${12}
      ${"emoji split"}       | ${"a😀b😃c😄d"}        | ${12}
      ${"long, MTU 23"}      | ${LONG_TEXT}           | ${computeChunkDataLength(20)}
      ${"long, max payload"} | ${LONG_TEXT}           | ${computeChunkDataLength(512)}
    `("$label", ({ text, chunkDataLength }: ChunkRoundTripArgs) => {
      expect(chunkRoundTrip({ text, chunkDataLength })).toBe(text);
    });

    it("always emits at least one chunk", () => {
      // act
      const frames = splitIntoChunks({ bytes: new Uint8Array(), rev: 3, chunkDataLength: 12 });

      // assert
      expect(frames).toHaveLength(1);
      expect(decodeChunk(frames[0] ?? new Uint8Array())).toEqual({
        rev: 3,
        index: 0,
        count: 1,
        data: new Uint8Array(),
      });
    });

    it("numbers chunks and keeps them within the payload length", () => {
      // arrange
      const maxPayloadLength = 185;

      // act
      const frames = splitIntoChunks({
        bytes: utf8Encode(LONG_TEXT),
        rev: 9,
        chunkDataLength: computeChunkDataLength(maxPayloadLength),
      });
      const chunks = frames.map((frame) => decodeChunk(frame));

      // assert
      frames.forEach((frame) => expect(frame.length).toBeLessThanOrEqual(maxPayloadLength));
      chunks.forEach((chunk, index) => expect(chunk).toMatchObject({ rev: 9, index, count: frames.length }));
    });

    it("clamps the chunk data length to the ATT limits", () => {
      expect(computeChunkDataLength(5)).toBe(20 - CHUNK_HEADER_LENGTH);
      expect(computeChunkDataLength(4096)).toBe(512 - CHUNK_HEADER_LENGTH);
    });

    it("rejects invalid chunks", () => {
      expect(decodeChunk(new Uint8Array())).toBeNull();
      expect(decodeChunk(Uint8Array.from([0, 0, 0, 1]))).toBeNull();
      expect(decodeChunk(encodeChunk({ rev: 1, index: 2, count: 2, data: new Uint8Array() }))).toBeNull();
      expect(decodeChunk(encodeChunk({ rev: 1, index: 0, count: 0, data: new Uint8Array() }))).toBeNull();
    });
  });
});
