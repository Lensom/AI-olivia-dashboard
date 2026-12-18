import { describe, expect, it } from "vitest";
import { isDark } from "./theme";

describe("the theme", () => {
  it("follows the system unless a choice was made", () => {
    expect(isDark(null, true)).toBe(true);
    expect(isDark(null, false)).toBe(false);
    expect(isDark("something old", true)).toBe(true);
  });

  it("a choice wins over the system", () => {
    expect(isDark("light", true)).toBe(false);
    expect(isDark("dark", false)).toBe(true);
  });
});
