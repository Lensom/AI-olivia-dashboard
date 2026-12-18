/*
 * Keyboard for the small action menus (⋯, the account menu): ↑ ↓ move between items and wrap around, Home and End
 * jump to the first and last. Esc and closing are the menu's own; this only moves focus.
 */

/** The item to focus after `key`, from item `at` (-1: none focused) of `count`; null for a key that isn't ours. */
export function nextMenuItem(key: string, at: number, count: number): number | null {
  if (!count) return null;
  if (key === "ArrowDown") return at < 0 ? 0 : (at + 1) % count;
  if (key === "ArrowUp") return at < 0 ? count - 1 : (at - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

/** onKeyDown of an element with role="menu". */
export function onMenuKeys(e: React.KeyboardEvent<HTMLElement>) {
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
  const next = nextMenuItem(e.key, items.indexOf(document.activeElement as HTMLElement), items.length);
  if (next === null) return;
  e.preventDefault();
  items[next].focus();
}

/** Focuses a menu's first item once it's on screen (so the keyboard is in the menu as soon as it opens). */
export function focusFirstItem(menu: HTMLElement | null) {
  requestAnimationFrame(() => menu?.querySelector<HTMLElement>('[role="menuitem"]')?.focus());
}
