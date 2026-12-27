"use client";

/*
 * The parts every long list page shares (Films, Books, Must visit, Improvements, Purchases…), so they look and
 * behave the same everywhere: a row of filter chips, a Filters panel for the rest with the active ones as chips,
 * a sort with its direction, a More menu for occasional actions, and "Show more" after a hundred rows.
 * Filters and the sort are remembered with `useUrlFilters` / `useStoredState` (url-filters.ts).
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronIcon, CloseIcon, FilterIcon, inlineIcon } from "@/components/layout/icons";
import { investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { useT } from "@/lib/i18n";

export type SortDir = "asc" | "desc";

/** A filter chip; dark while it narrows the list. */
export const listChip = (active: boolean) =>
  `inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
    active ? "border-ink bg-ink text-paper" : "border-black/10 bg-white text-ink-2 hover:bg-surface"
  }`;

/** A select in the Filters panel: dark while it narrows the list, like a chip that's on. */
export const listPick = (active: boolean) =>
  `rounded-full border px-3 py-1 text-xs ${active ? "border-ink bg-ink text-paper" : "border-black/10 bg-white text-ink-2"}`;

/** The search box at the start of a filter row: 16px on phones, so iOS doesn't zoom in. */
export const listSearch =
  "w-full rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-base outline-none focus:border-black/25 sm:w-60 sm:text-xs";

/** The sort select next to its direction button. */
export const listSortSelect = "rounded-full border border-black/10 bg-white px-3 py-1 text-xs text-ink-2";

export const menuItem =
  "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm text-ink-2 hover:bg-surface disabled:text-faint disabled:hover:bg-transparent";

/**
 * Occasional actions (import, export, a catalogue fill) in one menu, so the page's main button is the only one
 * asking for attention. `count`, when given, sits on the button: how many rows an action is still waiting on.
 * Closes on a click outside, on Escape, and when an item calls `close`.
 */
export function MoreMenu({
  label,
  count,
  title,
  children,
}: {
  label?: string;
  count?: number;
  title?: string;
  children: (close: () => void) => ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className={investingToolbarBtn} title={title}>
        {label ?? t("More")}
        {count ? <span className="ml-1.5 tabular-nums text-subtle">{count}</span> : null}
        <ChevronIcon className={`${inlineIcon} ml-1 transition-transform ${open ? "-rotate-90" : "rotate-90"}`} />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 z-20 mt-1.5 w-60 rounded-xl border border-black/10 bg-white p-1 shadow-pop">
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  );
}

/** A table column header that sorts by its column; clicking it again flips the direction. */
export function SortHeader<K extends string>({
  label,
  sortKey,
  sort,
  dir,
  onSort,
  className = "px-3 py-2 font-medium",
}: {
  label: string;
  sortKey: K;
  sort: K;
  dir: SortDir;
  onSort: (key: K) => void;
  className?: string;
}) {
  const active = sort === sortKey;
  return (
    <th className={className} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => onSort(sortKey)} className={`inline-flex items-center gap-1 whitespace-nowrap hover:text-ink ${active ? "text-ink" : ""}`}>
        {label}
        <span aria-hidden className={active ? "" : "opacity-0"}>
          {dir === "asc" && active ? "↑" : "↓"}
        </span>
      </button>
    </th>
  );
}

/** The sort's direction. Cards and phones have no column headers to click, so it lives next to the sort select. */
export function SortDirButton({ dir, onFlip }: { dir: SortDir; onFlip: () => void }) {
  const t = useT();
  const label = dir === "asc" ? t("Ascending: tap for descending") : t("Descending: tap for ascending");
  return (
    <button
      type="button"
      onClick={onFlip}
      className="rounded-full border border-black/10 bg-white px-2.5 py-1 text-xs text-ink-2 hover:bg-surface"
      aria-label={label}
      title={label}
    >
      {dir === "asc" ? "↑" : "↓"}
    </button>
  );
}

/** The chip that opens the Filters panel, with how many of its filters are on. */
export function FiltersToggle({ open, onToggle, active, controls }: { open: boolean; onToggle: () => void; active: number; controls: string }) {
  const t = useT();
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={controls} className={listChip(open)}>
      <FilterIcon className={`${inlineIcon} mr-1`} />
      {t("Filters")}
      {active ? <span className="ml-1 tabular-nums opacity-60">{active}</span> : null}
    </button>
  );
}

/** The panel the Filters chip opens. */
export function FiltersPanel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div id={id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-black/5 bg-surface p-3">
      {children}
    </div>
  );
}

export type ActiveFilter = { label: string; clear: () => void };

/** Each filter that's on as a chip with ×, how many rows are left, and Clear all. */
export function ActiveFilters({ filters, shown, onClearAll }: { filters: ActiveFilter[]; shown: number; onClearAll: () => void }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {filters.map((x) => (
        <button
          key={x.label}
          type="button"
          onClick={x.clear}
          className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-deep hover:bg-accent-light"
          aria-label={t("Remove filter {v}", { v: x.label })}
        >
          {x.label}
          <CloseIcon className="h-3 w-3" />
        </button>
      ))}
      <span className="text-xs tabular-nums text-muted">{t("{n} shown", { n: shown })}</span>
      <button type="button" onClick={onClearAll} className="text-xs font-medium text-accent hover:underline">
        {t("Clear all")}
      </button>
    </div>
  );
}

/** Rows drawn at first, and added by each "Show more". */
export const PAGE = 100;

/**
 * The first hundred rows of a long list, then a hundred more at a time. `resetKey` is whatever shapes the list
 * (filters, sort): when it changes, the list starts over from the top.
 */
export function usePaged<T>(list: readonly T[], resetKey: string) {
  const [more, setMore] = useState({ key: resetKey, n: PAGE });
  const limit = more.key === resetKey ? more.n : PAGE;
  return {
    shown: list.length > limit ? list.slice(0, limit) : list,
    total: list.length,
    showMore: () => setMore({ key: resetKey, n: limit + PAGE }),
  };
}

/** "Show more" and "100 of 1,234" under a list that isn't drawn whole; nothing when it is. */
export function ShowMore({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  const t = useT();
  if (shown >= total) return null;
  return (
    <div className="flex items-center justify-center gap-3">
      <button type="button" onClick={onMore} className={investingToolbarBtn}>
        {t("Show more")}
      </button>
      <span className="text-xs tabular-nums text-subtle">{t("{shown} of {total}", { shown, total })}</span>
    </div>
  );
}
