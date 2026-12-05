"use client";

/* Looks shared by the Plans views: class strings, the progress bar, a dialog and moving an item in a list. */

import { useEffect } from "react";

export const card = "rounded-2xl border border-black/5 bg-white/90 shadow-card";

export const field = "min-w-0 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-base outline-none focus:border-black/25 sm:text-sm";

export const btn = "rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-sm font-medium text-ink-2 hover:bg-surface";

export const primary = "rounded-full bg-ink px-3.5 py-1.5 text-sm font-medium text-paper hover:bg-black disabled:opacity-40";

export const chip = (on: boolean) =>
  `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${on ? "border-ink bg-ink text-paper" : "border-black/10 bg-white text-ink-2 hover:bg-surface"}`;

export function Bar({ value }: { value: number }) {
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-black/5">
      <span className="block h-full w-full origin-left bg-emerald-600 transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${value / 100})` }} />
    </span>
  );
}

/** Moves the entry at `at` one step up or down in a list. */
export const step = <T,>(list: T[], at: number, dir: -1 | 1): T[] => {
  if (at < 0 || at + dir < 0 || at + dir >= list.length) return list;
  const next = [...list];
  [next[at], next[at + dir]] = [next[at + dir], next[at]];
  return next;
};

// ---- Dialogs ----

export function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={label} className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <h2 className="text-lg font-semibold text-ink">{label}</h2>
        {children}
      </div>
    </div>
  );
}
