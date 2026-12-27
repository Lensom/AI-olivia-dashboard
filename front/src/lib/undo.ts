/*
 * The one "Deleted · Undo" toast of the app (components/layout/undo-toast.tsx shows it). A delete happens right away
 * instead of asking first; the toast offers to take it back for a few seconds. One offer at a time: a new one
 * replaces the last. `owner` is the document it belongs to, so a later change there (which the undo would wipe)
 * can withdraw it without touching another page's offer.
 */

export const UNDO_MS = 6000;

export type UndoOffer = { id: number; owner: string; text: string; undo: () => void };

let offer: UndoOffer | null = null;
let seq = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function set(next: UndoOffer | null) {
  if (timer) clearTimeout(timer);
  timer = null;
  offer = next;
  if (next) timer = setTimeout(() => offer?.id === next.id && set(null), UNDO_MS);
  for (const fn of listeners) fn();
}

/** Shows the toast for `undo`; returns its id. */
export function offerUndo(owner: string, text: string, undo: () => void): number {
  seq += 1;
  set({ id: seq, owner, text, undo });
  return seq;
}

/** Withdraws the offer, if it's still this owner's (and this one, given an id). */
export function dismissUndo(owner?: string, id?: number) {
  if (!offer || (owner !== undefined && offer.owner !== owner) || (id !== undefined && offer.id !== id)) return;
  set(null);
}

/** The toast's button: closes it and runs the undo. */
export function takeUndo() {
  const taken = offer;
  set(null);
  taken?.undo();
}

export const getUndo = () => offer;

export function subscribeUndo(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * `item` back in `list` at `index` (or at the end, if the list got shorter), unless it's there already. For undos
 * that put one row back instead of the whole document, so changes made since stay.
 */
export function putBack<T extends { id: string }>(list: T[], item: T, index: number): T[] {
  if (list.some((x) => x.id === item.id)) return list;
  const next = [...list];
  next.splice(index < 0 ? next.length : Math.min(index, next.length), 0, item);
  return next;
}

/** `putBack` for several rows removed together, each with the index it had before any of them went. */
export function putAllBack<T extends { id: string }>(list: T[], removed: readonly { item: T; index: number }[]): T[] {
  // From the top down, so each index is right again by the time its row goes in.
  return [...removed].sort((a, b) => a.index - b.index).reduce((l, r) => putBack(l, r.item, r.index), list);
}
