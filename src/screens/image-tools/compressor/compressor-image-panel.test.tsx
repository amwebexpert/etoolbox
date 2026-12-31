import { describe, expect, it } from "vitest";

import { CompressorImagePanel } from "./compressor-image-panel";

describe("compressor-image-panel", () => {
  it("is an exported React component", () => {
    // act
    const componentType = typeof CompressorImagePanel;

    // assert
    expect(componentType).toBe("function");
  });
});
