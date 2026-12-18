import { describe, expect, it } from "vitest";
import { nextMenuItem } from "./menu-keys";

describe("moving through a menu with the keyboard", () => {
  it("↓ and ↑ go to the next and previous item and wrap around", () => {
    expect(nextMenuItem("ArrowDown", 0, 3)).toBe(1);
    expect(nextMenuItem("ArrowDown", 2, 3)).toBe(0);
    expect(nextMenuItem("ArrowUp", 0, 3)).toBe(2);
  });

  it("with nothing focused, ↓ starts at the top and ↑ at the bottom", () => {
    expect(nextMenuItem("ArrowDown", -1, 3)).toBe(0);
    expect(nextMenuItem("ArrowUp", -1, 3)).toBe(2);
  });

  it("Home and End jump to the ends; other keys and empty menus are left alone", () => {
    expect(nextMenuItem("Home", 2, 3)).toBe(0);
    expect(nextMenuItem("End", 0, 3)).toBe(2);
    expect(nextMenuItem("Enter", 0, 3)).toBeNull();
    expect(nextMenuItem("ArrowDown", -1, 0)).toBeNull();
  });
});
