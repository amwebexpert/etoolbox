import { describe, expect, it } from "vitest";

import { deriveLogoColors } from "./app-logo.utils";

describe("app-logo.utils", () => {
  describe("deriveLogoColors", () => {
    it("should keep primary and secondary as their own shades", () => {
      // arrange
      const args = { primary: "#1677ff", secondary: "#52c41a" };

      // act
      const colors = deriveLogoColors(args);

      // assert

      expect(colors.shade2).toBe("#1677ff");
      expect(colors.shade3).toBe("#1677ff");
      expect(colors.shade5).toBe("#52c41a");
    });

    it("should darken, blend and lighten the derived shades", () => {
      // arrange
      const args = { primary: "#000000", secondary: "#ffffff" };

      // act
      const colors = deriveLogoColors(args);

      // assert

      expect(colors.shade1).toBe("#000000");
      expect(colors.shade4).toBe("#808080");
      expect(colors.shade6).toBe("#ffffff");
    });
  });
});
