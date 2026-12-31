import { describe, expect, it } from "vitest";

import { getDelimiterDisplay } from "./csv-parser-stats.utils";

describe("csv-parser-stats.utils", () => {
  describe("getDelimiterDisplay", () => {
    it.each([
      { delimiter: "\t", expected: "Tab" },
      { delimiter: " ", expected: "Space" },
      { delimiter: ";", expected: ";" },
    ])("should display $delimiter as $expected", ({ delimiter, expected }) => {
      expect(getDelimiterDisplay(delimiter)).toBe(expected);
    });
  });
});
