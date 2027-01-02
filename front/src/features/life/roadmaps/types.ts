"use client";

/**
 * Life → Roadmaps (back/app/roadmaps/router.py): the roadmaps are written here, in plans-2027.ts, learning.ts,
 * fullstack.ts, sport.ts, cooking.ts and romanian.ts; the server keeps only the progress, per roadmap slug and item id. Ids must never change once used:
 * reword an item freely, but give a new item a new id.
 */

import { useCallback } from "react";
import type { BoardItem, BoardLook, BoardProgress, BoardTag, BoardTopic } from "@/features/shared/roadmap-board";
import { useSavedDoc } from "@/lib/use-saved-doc";

export type RoadmapDef = {
  slug: string;
  /** The tab's name, an i18n key. */
  label: string;
  /** What the roadmap is for, in a line or two. */
  lead: string;
  /** The line at the end of the road. */
  finish?: string;
  tags?: Record<string, BoardTag>;
  /** The area (areas.ts) of every item without a tag of its own: Sport's items are all "sport". */
  area?: string;
  topics: BoardTopic[];
};

/** Item id → the day it was moved to in the calendar. */
export type RoadmapDays = Record<string, string>;
/** A week's Sunday → habit id → 1 kept / 0 missed. */
export type HabitWeeks = Record<string, Record<string, 0 | 1>>;
export type RoadmapsDoc = { progress: Record<string, BoardProgress>; days: Record<string, RoadmapDays>; weeks: HabitWeeks };

/** An item: id, name, hint, 1 for must-have or 0 for a bonus, and the area it belongs to. */
export const item = (id: string, name: string, hint: string, must: 0 | 1 = 1, tag?: string): BoardItem => ({ id, name, hint, must: must === 1, tag });

/**
 * An item that ticks itself from another roadmap: `refs` are that roadmap's item ids or topic keys, a topic meaning
 * its must-have items (a bonus left undone doesn't hold the summary back).
 */
export const follow = (it: BoardItem, def: RoadmapDef, ...refs: string[]): BoardItem => ({
  ...it,
  follows: {
    slug: def.slug,
    label: def.label,
    ids: refs.flatMap((r) => def.topics.find((tp) => tp.key === r)?.items.filter((i) => i.must).map((i) => i.id) ?? [r]),
  },
});

/** A roadmap's progress with the items that follow other roadmaps worked out from those. */
export function withFollows(def: RoadmapDef, all: Record<string, BoardProgress>): BoardProgress {
  const own = all[def.slug] ?? {};
  let out: BoardProgress | null = null;
  for (const tp of def.topics)
    for (const i of tp.items) {
      if (!i.follows) continue;
      const theirs = all[i.follows.slug] ?? {};
      const states = i.follows.ids.map((id) => theirs[id] ?? 0);
      const s = states.length && states.filter((x) => x === 2).length >= (i.follows.need ?? states.length) ? 2 : states.some((x) => x) ? 1 : 0;
      out ??= { ...own };
      if (s) out[i.id] = s;
      else delete out[i.id];
    }
  return out ?? own;
}

/** An item with its own day, for a check that belongs to a date ("end of March"). */
export const dated = (on: string, ...args: Parameters<typeof item>): BoardItem => ({ ...item(...args), on });

/** Looks for topics, in the colours Career uses. Literal class strings, so Tailwind finds them. */
export const LOOKS = {
  amber: { dot: "border-amber-600 text-amber-700", tag: "bg-amber-50 text-amber-800", must: "border-amber-400/70" },
  blue: { dot: "border-blue-600 text-blue-700", tag: "bg-blue-50 text-blue-800", must: "border-blue-400/70" },
  emerald: { dot: "border-emerald-700 text-emerald-700", tag: "bg-emerald-50 text-emerald-800", must: "border-emerald-500/70" },
  rose: { dot: "border-rose-600 text-rose-700", tag: "bg-rose-50 text-rose-800", must: "border-rose-400/70" },
  violet: { dot: "border-violet-600 text-violet-700", tag: "bg-violet-50 text-violet-800", must: "border-violet-400/70" },
  stone: { dot: "border-stone-500 text-stone-600", tag: "bg-stone-100 text-stone-700", must: "border-stone-400" },
} satisfies Record<string, Omit<BoardLook, "label">>;

export const look = (color: keyof typeof LOOKS, label: string): BoardLook => ({ ...LOOKS[color], label });

/** The topic that is on today, or else the next one to start within a month, for Home. */
export function currentTopic(topics: readonly BoardTopic[], day: string): { topic: BoardTopic; next: boolean } | null {
  const now = topics.find((tp) => tp.from && tp.to && tp.from <= day && day <= tp.to);
  if (now) return { topic: now, next: false };
  const soon = new Date(`${day}T00:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 31);
  const limit = soon.toISOString().slice(0, 10);
  const upcoming = topics.filter((tp) => tp.from && tp.from > day && tp.from <= limit).sort((a, b) => a.from!.localeCompare(b.from!))[0];
  return upcoming ? { topic: upcoming, next: true } : null;
}

/** Items of topics already over and not done: what was left behind. */
export const overdueCount = (topics: readonly BoardTopic[], progress: BoardProgress, day: string) =>
  topics.filter((tp) => tp.to && tp.to < day).reduce((n, tp) => n + tp.items.filter((i) => progress[i.id] !== 2).length, 0);

const NO_PROGRESS: RoadmapsDoc = { progress: {}, days: {}, weeks: {} };

/**
 * The progress document, saved whole on every change (use-saved-doc.ts). `doc` is null until it has loaded, so the
 * boards don't show everything as not started for a moment.
 */
export function useRoadmapProgress() {
  const { doc, ready, error, edit, editWithUndo } = useSavedDoc<RoadmapsDoc>("/life/roadmaps", NO_PROGRESS, {
    read: (d) => ({ progress: d.progress ?? {}, days: d.days ?? {}, weeks: d.weeks ?? {} }),
    loadError: "Could not load your progress. Is the backend running?",
  });
  const update = useCallback((change: (prev: RoadmapsDoc) => RoadmapsDoc) => void edit(change), [edit]);

  const save = useCallback(
    (slug: string, progress: BoardProgress) => update((d) => ({ ...d, progress: { ...d.progress, [slug]: progress } })),
    [update],
  );

  /** Moves an item to a day in the calendar; null puts it back on the day it was given. */
  const moveTo = useCallback(
    (slug: string, id: string, day: string | null) =>
      update((d) => {
        const days = { ...(d.days[slug] ?? {}) };
        if (day) days[id] = day;
        else delete days[id];
        return { ...d, days: { ...d.days, [slug]: days } };
      }),
    [update],
  );

  /** Moves several items at once (the month review), as one change you can take back from the "Undo" toast. */
  const moveMany = useCallback(
    (moves: { slug: string; id: string; day: string }[], undoText: string) =>
      void editWithUndo((d) => {
        const days = { ...d.days };
        for (const m of moves) days[m.slug] = { ...(days[m.slug] ?? {}), [m.id]: m.day };
        return { ...d, days };
      }, undoText),
    [editWithUndo],
  );

  /** Marks a weekly habit kept (1) or missed (0) in the review of the week ending on `sunday`; null clears it. */
  const markWeek = useCallback(
    (sunday: string, habit: string, mark: 0 | 1 | null) =>
      update((d) => {
        const week = { ...(d.weeks[sunday] ?? {}) };
        if (mark === null) delete week[habit];
        else week[habit] = mark;
        const weeks = { ...d.weeks, [sunday]: week };
        if (!Object.keys(week).length) delete weeks[sunday];
        return { ...d, weeks };
      }),
    [update],
  );

  return { doc: ready ? doc : null, error, save, moveTo, moveMany, markWeek };
}
