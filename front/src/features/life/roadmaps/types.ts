"use client";

/**
 * Life → Roadmaps (back/app/roadmaps/router.py): the roadmaps are written here, in plans-2027.ts, sport.ts,
 * cooking.ts and romanian.ts; the server keeps only the progress, per roadmap slug and item id. Ids must never change once used:
 * reword an item freely, but give a new item a new id.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { BoardItem, BoardLook, BoardProgress, BoardTag, BoardTopic } from "@/features/shared/roadmap-board";
import { apiFetch } from "@/lib/api";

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
      const s = states.length && states.every((x) => x === 2) ? 2 : states.some((x) => x) ? 1 : 0;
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

/**
 * Loads the progress document and saves it whole on every change, one save after another so quick clicks arrive
 * in order. A failed save puts back what was there before, unless something changed it since.
 */
export function useRoadmapProgress(token: string | null) {
  const [doc, setDoc] = useState<RoadmapsDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<RoadmapsDoc>({ progress: {}, days: {}, weeks: {} });
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    if (!token) return;
    let alive = true;
    apiFetch<RoadmapsDoc>("/life/roadmaps", { token })
      .then((d) => {
        if (!alive) return;
        latest.current = { progress: d.progress ?? {}, days: d.days ?? {}, weeks: d.weeks ?? {} };
        setDoc(latest.current);
      })
      .catch(() => alive && setError("Could not load your progress. Is the backend running?"));
    return () => {
      alive = false;
    };
  }, [token]);

  const update = useCallback(
    (change: (prev: RoadmapsDoc) => RoadmapsDoc) => {
      const prev = latest.current;
      const next = change(prev);
      latest.current = next;
      setDoc(next);
      queue.current = queue.current.then(() =>
        apiFetch("/life/roadmaps", { token: token ?? undefined, method: "PUT", body: JSON.stringify(latest.current) })
          .then(() => setError(null))
          .catch(() => {
            if (latest.current === next) {
              latest.current = prev;
              setDoc(prev);
            }
            setError("Could not save — the change was undone.");
          }),
      );
    },
    [token],
  );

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

  return { doc, error, save, moveTo, markWeek };
}
