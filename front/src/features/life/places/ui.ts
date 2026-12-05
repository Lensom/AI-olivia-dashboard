/* Looks and shapes shared by the Must visit page and its parts. */

import { type Place, type PlaceCategory, type Places } from "@/features/life/places/types";

// 16px on phones: iOS zooms into a smaller field.
export const field = "min-w-0 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-base outline-none focus:border-black/25 sm:text-sm";

export const panel = "rounded-2xl border border-black/5 bg-white/90 shadow-card";

export const chip = (on: boolean) =>
  `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${on ? "border-ink bg-ink text-paper" : "border-black/10 bg-white text-ink-2 hover:bg-surface"}`;

export const smallBtn = "rounded px-1.5 py-0.5 text-xs text-subtle hover:bg-sunken hover:text-ink";

export type Edit = (change: (p: Places) => Places) => void;

export type Row = { place: Place; category: PlaceCategory };

export type Editing = { place: Place; categoryId: string; isNew: boolean };
