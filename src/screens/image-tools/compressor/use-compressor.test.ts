import { describe, expect, it } from "vitest";

import { useCompressor } from "./use-compressor";

describe("use-compressor", () => {
  it("is an exported React hook", () => {
    // act
    const hookType = typeof useCompressor;

    // assert
    expect(hookType).toBe("function");
  });
});
