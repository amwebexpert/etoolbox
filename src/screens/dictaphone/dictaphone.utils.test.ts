import { describe, expect, it } from "vitest";

import {
  buildTranscriptFileName,
  computeChangedRange,
  computeReconnectDelayMs,
  isProtocolVersionMismatch,
  isUserCancelledError,
  splitTextAtRange,
} from "./dictaphone.utils";
import { LIVE_TRANSCRIPT_PROTOCOL_VERSION } from "./protocol/live-transcript.protocol";

interface DelayCase {
  attempt: number;
  expected: number;
}

describe("dictaphone.utils", () => {
  describe("computeReconnectDelayMs", () => {
    it.each`
      attempt | expected
      ${1}    | ${1000}
      ${2}    | ${2000}
      ${3}    | ${4000}
      ${5}    | ${16000}
    `("waits $expected ms before attempt $attempt", ({ attempt, expected }: DelayCase) => {
      expect(computeReconnectDelayMs(attempt)).toBe(expected);
    });
  });

  describe("computeChangedRange", () => {
    it("uses the patch position for a middle insertion", () => {
      // act
      const range = computeChangedRange({
        prevText: "Bonjour monde.",
        nextText: "Bonjour tout le monde.",
        message: { t: "patch", rev: 2, base: 1, pos: 8, del: 0, ins: "tout le ", len: 22, hash: 0, caret: 16 },
      });

      // assert
      expect(range).toEqual({ start: 8, end: 16 });
    });

    it("diffs the texts for a snapshot", () => {
      // act
      const range = computeChangedRange({
        prevText: "Bonjour monde.",
        nextText: "Bonjour tout le monde.",
        message: { t: "snap", rev: 3, text: "Bonjour tout le monde.", caret: 16 },
      });

      // assert
      expect(range).toEqual({ start: 8, end: 16 });
    });

    it("returns null for a recording state change", () => {
      // act
      const range = computeChangedRange({ prevText: "a", nextText: "a", message: { t: "state", isRecording: true } });

      // assert
      expect(range).toBeNull();
    });
  });

  describe("splitTextAtRange", () => {
    it("splits around the highlighted range", () => {
      // act
      const parts = splitTextAtRange({ text: "Bonjour tout le monde.", range: { start: 8, end: 16 } });

      // assert
      expect(parts).toEqual({ before: "Bonjour ", highlighted: "tout le ", after: "monde." });
    });

    it("clamps out-of-range values", () => {
      // act
      const parts = splitTextAtRange({ text: "abc", range: { start: 2, end: 10 } });

      // assert
      expect(parts).toEqual({ before: "ab", highlighted: "c", after: "" });
    });

    it("keeps the whole text when there is no range", () => {
      // act
      const parts = splitTextAtRange({ text: "abc", range: null });

      // assert
      expect(parts).toEqual({ before: "abc", highlighted: "", after: "" });
    });
  });

  describe("misc helpers", () => {
    it("detects a protocol version mismatch", () => {
      // arrange
      const info = { protocolVersion: LIVE_TRANSCRIPT_PROTOCOL_VERSION + 1, appVersion: "1.0.0", deviceName: "Pixel" };

      // act
      const isMismatch = isProtocolVersionMismatch(info);

      // assert
      expect(isMismatch).toBe(true);
      expect(isProtocolVersionMismatch(null)).toBe(false);
    });

    it("recognizes a cancelled Bluetooth chooser", () => {
      expect(isUserCancelledError(new DOMException("User cancelled", "NotFoundError"))).toBe(true);
      expect(isUserCancelledError(new Error("boom"))).toBe(false);
    });

    it("builds a timestamped transcript file name", () => {
      expect(buildTranscriptFileName(new Date(2026, 0, 2, 3, 4, 5))).toBe(
        "dictaphone-transcript-2026-01-02-030405.txt"
      );
    });
  });
});
