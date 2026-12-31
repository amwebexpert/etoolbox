import { describe, expect, it } from "vitest";

import { useImageDimensions } from "./use-image-dimensions";

describe("use-image-dimensions", () => {
  it("is an exported React hook", () => {
    // act
    const hookType = typeof useImageDimensions;

    // assert
    expect(hookType).toBe("function");
  });
});
