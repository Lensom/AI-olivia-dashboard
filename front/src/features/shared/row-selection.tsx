"use client";

/*
 * Picking several rows of a long list at once (Films, Books…), to delete them together instead of opening each one.
 * Edit turns it on: the first column becomes checkboxes and a click anywhere on a row, card or poster picks it
 * instead of opening it. The bar at the bottom says how many are picked and deletes them.
 */

import { useEffect, useRef, useState } from "react";
import { CheckIcon, CloseIcon, ThumbUpIcon } from "@/components/layout/icons";
import { investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { useT } from "@/lib/i18n";

type Row = { id: string };

export type RowSelection = {
  on: boolean;
  start: () => void;
  stop: () => void;
  has: (id: string) => boolean;
  /** Picks or unpicks a row; with `range` (Shift), picks everything between it and the last one clicked. */
  toggle: (id: string, range?: boolean) => void;
  count: number;
  /** Picked rows the current filters hide: still picked, so you can search for one after another. */
  hidden: number;
  allShown: boolean;
  toggleAll: () => void;
};

/** `all` is every row that can be picked, `visible` the ones passing the filters, in the order they're shown. */
export function useRowSelection(all: readonly Row[], visible: readonly Row[]): RowSelection {
  const [on, setOn] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const last = useRef<string | null>(null);

  const stop = () => {
    setOn(false);
    setPicked(new Set());
    last.current = null;
  };

  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      // Escape in an open dialog closes that dialog only.
      if (e.key !== "Escape" || document.querySelector('[role="dialog"]')) return;
      setOn(false);
      setPicked(new Set());
      last.current = null;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on]);

  const count = all.filter((r) => picked.has(r.id)).length;
  const shown = visible.filter((r) => picked.has(r.id)).length;
  const allShown = visible.length > 0 && shown === visible.length;

  return {
    on,
    start: () => setOn(true),
    stop,
    has: (id) => picked.has(id),
    toggle: (id, range = false) => {
      const from = range && last.current ? visible.findIndex((r) => r.id === last.current) : -1;
      const to = visible.findIndex((r) => r.id === id);
      last.current = id;
      setPicked((prev) => {
        const next = new Set(prev);
        if (from >= 0 && to >= 0) for (const r of visible.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(r.id);
        else if (!next.delete(id)) next.add(id);
        return next;
      });
    },
    count,
    hidden: count - shown,
    allShown,
    toggleAll: () =>
      setPicked((prev) => {
        const next = new Set(prev);
        for (const r of visible) {
          if (allShown) next.delete(r.id);
          else next.add(r.id);
        }
        return next;
      }),
  };
}

/** The checkbox in the table's head: all the rows the filters leave, or none. */
export function SelectAllBox({ selection }: { selection: RowSelection }) {
  const t = useT();
  const some = selection.count > selection.hidden && !selection.allShown;
  return (
    <input
      type="checkbox"
      checked={selection.allShown}
      ref={(el) => {
        if (el) el.indeterminate = some;
      }}
      onChange={selection.toggleAll}
      aria-label={t("Select all")}
      title={t("Select all")}
      className="mx-auto block h-4 w-4 cursor-pointer accent-accent"
    />
  );
}

/** A row's checkbox. Shift-click picks everything from the last one clicked. */
export function SelectBox({ selection, id, title }: { selection: RowSelection; id: string; title: string }) {
  const t = useT();
  return (
    <input
      type="checkbox"
      checked={selection.has(id)}
      onChange={(e) => selection.toggle(id, (e.nativeEvent as MouseEvent).shiftKey)}
      aria-label={t("Select “{title}”", { title })}
      className="mx-auto block h-4 w-4 cursor-pointer accent-accent"
    />
  );
}

/** The same mark on a card or poster, where the whole card is the button. */
export function SelectMark({ on, className = "" }: { on: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border shadow-sm ${
        on ? "border-accent bg-accent text-on-strong" : "border-black/20 bg-white"
      } ${className}`}
    >
      {on ? <CheckIcon className="h-4 w-4" /> : null}
    </span>
  );
}

/** Stays at the bottom of the screen while you pick. Deleting doesn't ask: the page offers Undo. */
export function SelectionBar({ selection, total, onDelete }: { selection: RowSelection; total: number; onDelete: () => void }) {
  const t = useT();
  if (!selection.on) return null;
  return (
    <div
      data-selection-bar // hides the assistant's button, which would cover Delete on a phone
      role="group"
      aria-label={t("Selected rows")}
      className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-2xl flex-wrap items-center gap-2 rounded-2xl border border-black/10 bg-white px-4 py-2.5 shadow-float"
    >
      <span role="status" className="mr-auto text-sm tabular-nums text-ink">
        {selection.count ? t("{n} selected", { n: selection.count }) : t("Pick what to delete")}
        {selection.hidden ? <span className="text-xs text-muted"> · {t("{n} hidden by filters", { n: selection.hidden })}</span> : null}
      </span>
      <button type="button" onClick={selection.toggleAll} disabled={!total} className={investingToolbarBtn}>
        {selection.allShown ? t("Clear selection") : `${t("Select all")} (${total})`}
      </button>
      <button
        type="button"
        onClick={onDelete}
        disabled={!selection.count}
        className="rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-on-strong disabled:cursor-not-allowed disabled:bg-black/10 disabled:text-muted"
      >
        {t("Delete")}
      </button>
      <button type="button" onClick={selection.stop} aria-label={t("Cancel")} title={t("Cancel")} className="rounded-full p-1 text-subtle hover:text-ink">
        <CloseIcon className="h-4 w-4" />
      </button>
    </div>
  );
}

/** "I recommend it" in a table row: a thumb rather than a checkbox, which would look like picking the row. */
export function RecommendButton({ on, title, onToggle }: { on: boolean; title: string; onToggle: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={t("Recommend {title}", { title })}
      title={t("I recommend it")}
      className={`mx-auto block rounded-full p-1.5 transition hover:bg-accent-soft hover:text-accent ${on ? "text-accent" : "text-faint"}`}
    >
      <ThumbUpIcon className="h-[18px] w-[18px]" on={on} />
    </button>
  );
}
