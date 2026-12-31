import { isNullish } from "@lichens-innovation/ts-common";
import { describe, expect, it } from "vitest";

import {
  applyPatch,
  buildTranscriptUpdate,
  computePatch,
  fnv1a,
  INITIAL_TRANSCRIPT_STATE,
  reduceTranscript,
  type TranscriptState,
} from "./live-transcript.diff";
import { createFrameReassembler, nextMessageSeq, splitIntoFrames } from "./live-transcript.framing";
import {
  decodeControlMessage,
  decodeTranscriptMessage,
  encodeJson,
  type TranscriptMessage,
  utf8Decode,
  utf8Encode,
} from "./live-transcript.protocol";

interface RoundTripArgs {
  prev: string;
  next: string;
}

const roundTrip = ({ prev, next }: RoundTripArgs): string =>
  applyPatch({ text: prev, patch: computePatch({ prev, next }) });

const createRandom = (seed: number) => {
  let state = seed;
  return (max: number): number => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state % max;
  };
};

const ALPHABET = ["a", "b", " ", "é", ".", "😀", "le", "\n"];

describe("live-transcript", () => {
  describe("live-transcript", () => {
    it.each`
      label                                      | prev                     | next
      ${"append at end"}                         | ${"Bonjour"}             | ${"Bonjour le monde"}
      ${"insert in the middle after caret move"} | ${"Bonjour monde."}      | ${"Bonjour tout le monde."}
      ${"interim rewrite of a middle segment"}   | ${"Début il était fin."} | ${"Début il était une fois fin."}
      ${"two distant edits in one window"}       | ${"aaa bbb ccc ddd"}     | ${"aaa XXX ccc YYY"}
      ${"deletion"}                              | ${"Bonjour le monde"}    | ${"Bonjour monde"}
      ${"clear"}                                 | ${"Bonjour le monde"}    | ${""}
      ${"from empty"}                            | ${""}                    | ${"Bonjour"}
      ${"repeated text"}                         | ${"le le le"}            | ${"le le le le"}
      ${"accents"}                               | ${"Ça été"}              | ${"Ça a été"}
      ${"emoji next to change"}                  | ${"a😀b"}                | ${"a😃b"}
      ${"emoji inserted"}                        | ${"ab"}                  | ${"a😀b"}
    `("$label", ({ prev, next }: RoundTripArgs) => {
      expect(roundTrip({ prev, next })).toBe(next);
    });

    it("produces a minimal patch for a middle insertion", () => {
      expect(computePatch({ prev: "Bonjour monde.", next: "Bonjour tout le monde." })).toEqual({
        pos: 8,
        del: 0,
        ins: "tout le ",
      });
    });

    it("never splits a surrogate pair", () => {
      // act
      const patch = computePatch({ prev: "x😀y", next: "x😃y" });

      // assert
      expect(patch.ins).toBe("😃");
      expect(utf8Decode(utf8Encode(patch.ins))).toBe("😃");
    });

    it("survives random edits (fuzz)", () => {
      // arrange
      const random = createRandom(42);
      let text = "";

      // act & assert
      for (let i = 0; i < 1000; i++) {
        const pos = random(text.length + 1);
        const del = random(Math.min(5, text.length - pos) + 1);
        const ins = Array.from({ length: random(4) }, () => ALPHABET[random(ALPHABET.length)]).join("");
        const next = text.slice(0, pos) + ins + text.slice(pos + del);
        expect(roundTrip({ prev: text, next })).toBe(next);
        text = next;
      }
    });
  });

  describe("buildTranscriptUpdate / reduceTranscript", () => {
    const syncedState = (text: string, rev = 1): TranscriptState => ({ ...INITIAL_TRANSCRIPT_STATE, text, rev });

    it("applies a patch sent after a middle insertion", () => {
      // arrange
      const prevText = "Un long texte qui sert de base pour la dictée en cours, assez long pour un patch.";
      const nextText = prevText.replace("texte", "texte inséré au milieu");

      // act
      const message = buildTranscriptUpdate({ prevText, prevRev: 1, nextText, caret: 30 });
      const { state, needsResync } = reduceTranscript({ state: syncedState(prevText), message });

      // assert
      expect(message.t).toBe("patch");
      expect(needsResync).toBe(false);
      expect(state.text).toBe(nextText);
      expect(state.rev).toBe(2);
      expect(state.caret).toBe(30);
    });

    it("sends a snapshot when the change is larger than half the text", () => {
      // act
      const message = buildTranscriptUpdate({
        prevText: "a".repeat(100),
        prevRev: 3,
        nextText: "b".repeat(100),
        caret: 0,
      });

      // assert
      expect(message).toEqual({ t: "snap", rev: 4, text: "b".repeat(100), caret: 0 });
    });

    it("asks for a resync when the base revision is stale", () => {
      // arrange
      const message = buildTranscriptUpdate({ prevText: "abc", prevRev: 5, nextText: "abcd", caret: 4 });

      // act
      const result = reduceTranscript({ state: syncedState("abc", 4), message });

      // assert
      expect(result.needsResync).toBe(true);
      expect(result.state.text).toBe("abc");
    });

    it("asks for a resync when the hash does not match", () => {
      // arrange
      const message: TranscriptMessage = {
        t: "patch",
        rev: 2,
        base: 1,
        pos: 3,
        del: 0,
        ins: "d",
        len: 4,
        hash: fnv1a("zzzz"),
        caret: 4,
      };

      // act
      const result = reduceTranscript({ state: syncedState("abc"), message });

      // assert
      expect(result.needsResync).toBe(true);
    });

    it("asks for a resync when the patch range is out of bounds", () => {
      // arrange
      const message: TranscriptMessage = {
        t: "patch",
        rev: 2,
        base: 1,
        pos: 10,
        del: 2,
        ins: "x",
        len: 1,
        hash: fnv1a("x"),
        caret: 0,
      };

      // act
      const result = reduceTranscript({ state: syncedState("abc"), message });

      // assert
      expect(result.needsResync).toBe(true);
    });

    it("tracks the recording state", () => {
      // act
      const { state } = reduceTranscript({
        state: INITIAL_TRANSCRIPT_STATE,
        message: { t: "state", isRecording: true },
      });

      // assert
      expect(state.isRecording).toBe(true);
    });
  });

  describe("framing", () => {
    it("reassembles a multi-frame message", () => {
      // arrange
      const payload = encodeJson({ t: "snap", rev: 1, text: "é😀".repeat(200), caret: 0 });
      const frames = splitIntoFrames({ payload, maxFrameLength: 20, messageSeq: 7 });
      const reassembler = createFrameReassembler();

      // act
      const results = frames.map((frame) => reassembler.push(frame));

      // assert
      const last = results.at(-1);
      expect(frames.length).toBeGreaterThan(1);
      expect(frames.every((frame) => frame.length <= 20)).toBe(true);
      expect(results.slice(0, -1).every((result) => isNullish(result.message))).toBe(true);
      expect(last?.isCorrupted).toBe(false);
      expect(decodeTranscriptMessage(last?.message ?? new Uint8Array())).toEqual({
        t: "snap",
        rev: 1,
        text: "é😀".repeat(200),
        caret: 0,
      });
    });

    it("handles a single-frame message", () => {
      // arrange
      const payload = encodeJson({ t: "resync" });

      // act
      const frames = splitIntoFrames({ payload, maxFrameLength: 185, messageSeq: 0 });
      const { message } = createFrameReassembler().push(frames[0] as Uint8Array);

      // assert
      expect(frames).toHaveLength(1);
      expect(decodeControlMessage(message ?? new Uint8Array())).toEqual({ t: "resync" });
    });

    it("flags lost frames", () => {
      // arrange
      const payload = encodeJson({ t: "snap", rev: 1, text: "x".repeat(100), caret: 0 });
      const first = splitIntoFrames({ payload, maxFrameLength: 20, messageSeq: 1 });
      const second = splitIntoFrames({ payload, maxFrameLength: 20, messageSeq: 2 });
      const reassembler = createFrameReassembler();

      // act
      reassembler.push(first[0] as Uint8Array);
      const orphan = reassembler.push(second[1] as Uint8Array);
      reassembler.push(first[0] as Uint8Array);
      const restarted = reassembler.push(second[0] as Uint8Array);

      // assert
      expect(orphan.isCorrupted).toBe(true);
      expect(restarted.isCorrupted).toBe(true);
    });

    it("wraps the message sequence on one byte", () => {
      expect(nextMessageSeq(255)).toBe(0);
    });
  });

  describe("message decoding", () => {
    it("rejects unknown or malformed messages", () => {
      expect(decodeTranscriptMessage(utf8Encode("not json"))).toBeNull();
      expect(decodeTranscriptMessage(encodeJson({ t: "nope" }))).toBeNull();
      expect(decodeControlMessage(encodeJson({ t: "snap" }))).toBeNull();
    });

    it("round-trips UTF-8", () => {
      // arrange
      const text = "Ça va? 😀 中文 \n";

      // act
      const decoded = utf8Decode(utf8Encode(text));

      // assert
      expect(decoded).toBe(text);
      expect(Array.from(utf8Encode("é"))).toEqual([0xc3, 0xa9]);
    });
  });
});
