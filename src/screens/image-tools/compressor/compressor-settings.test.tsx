import { describe, expect, it } from "vitest";

import { CompressorSettings } from "./compressor-settings";

describe("compressor-settings", () => {
  it("is an exported React component", () => {
    // act
    const componentType = typeof CompressorSettings;

    // assert
    expect(componentType).toBe("function");
  });
});
