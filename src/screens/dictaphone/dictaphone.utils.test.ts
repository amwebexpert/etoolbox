import { describe, expect, it } from "vitest";

import {
  buildTranscriptFileName,
  computeReconnectDelayMs,
  hasNewerTranscript,
  isProtocolVersionMismatch,
  isUserCancelledError,
} from "./dictaphone.utils";
import { LIVE_TRANSCRIPT_PROTOCOL_VERSION } from "./protocol/live-transcript.protocol";

interface NewerCase {
  remoteRev: number | null;
  localRev: number | null;
  expected: boolean;
}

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

  describe("hasNewerTranscript", () => {
    it.each`
      remoteRev | localRev | expected
      ${null}   | ${null}  | ${false}
      ${1}      | ${null}  | ${true}
      ${3}      | ${3}     | ${false}
      ${4}      | ${3}     | ${true}
      ${1}      | ${9}     | ${true}
    `("remote $remoteRev vs local $localRev -> $expected", ({ remoteRev, localRev, expected }: NewerCase) => {
      expect(hasNewerTranscript(remoteRev, localRev)).toBe(expected);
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
