/**
 * The roadmaps' items on days, for the calendar. Items are written with a topic's dates, not a day, so each is given
 * one here: spread evenly over its topic's days in order, each to the least busy day near its place, with weekends
 * taken only when the weekdays around are fuller. Habits kept all along (`ongoing` topics) start in the topic's first
 * three weeks rather than being spread over the year, and an item with its own day (`on`) keeps it. The result depends
 * only on the roadmaps, so moving one item by hand (stored in `days`) never shifts another.
 */

import type { BoardItem, BoardTopic } from "@/features/shared/roadmap-board";
import type { RoadmapDays, RoadmapDef } from "@/features/life/roadmaps/types";

export type Planned = {
  def: RoadmapDef;
  topic: BoardTopic;
  item: BoardItem;
  day: string;
  /** The area (areas.ts) the calendar counts it under. */
  area: string;
  /** Moved by hand from the day it was given. */
  moved: boolean;
};

const DAY_MS = 86_400_000;
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const addDays = (iso: string, n: number) => new Date(toMs(iso) + n * DAY_MS).toISOString().slice(0, 10);
/** 0 for Monday … 6 for Sunday. */
export const weekday = (iso: string) => (new Date(toMs(iso)).getUTCDay() + 6) % 7;
const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY_MS);

/** How far from the start an ongoing topic's habits are spread: they begin, they don't wait for autumn. */
const ONGOING_DAYS = 21;
/** A weekend day counts as this many items more, so plans keep to weekdays while those have room. */
const WEEKEND_WEIGHT = 2;

/** Each item's own day (before any moved by hand), by roadmap slug and item id. */
export function autoDays(defs: readonly RoadmapDef[]): Map<string, Map<string, string>> {
  const load = new Map<string, number>();
  const out = new Map<string, Map<string, string>>(defs.map((d) => [d.slug, new Map()]));
  const put = (slug: string, id: string, day: string) => {
    out.get(slug)!.set(id, day);
    load.set(day, (load.get(day) ?? 0) + 1);
  };

  for (const def of defs) for (const tp of def.topics) for (const i of tp.items) if (i.on) put(def.slug, i.id, i.on);

  // The shortest topics first: a week's setup gets its days before a half-year's items fill them.
  const topics = defs
    .flatMap((def) => def.topics.map((tp) => ({ def, tp })))
    .filter(({ tp }) => tp.from && tp.to)
    .sort((a, b) => daysBetween(a.tp.from!, a.tp.to!) - daysBetween(b.tp.from!, b.tp.to!) || a.tp.from!.localeCompare(b.tp.from!));

  for (const { def, tp } of topics) {
    const items = tp.items.filter((i) => !i.on);
    if (!items.length) continue;
    const length = Math.min(daysBetween(tp.from!, tp.to!) + 1, tp.ongoing ? ONGOING_DAYS : Infinity);
    const step = length / items.length;
    const reach = Math.max(1, Math.floor(step / 2));
    let prev = 0;
    items.forEach((i, n) => {
      const target = Math.floor((n + 0.5) * step);
      let best = -1;
      let bestScore = Infinity;
      // Never before the previous item, so a topic's steps stay in their order.
      for (let off = Math.max(prev, target - reach); off <= Math.min(length - 1, target + reach); off++) {
        const day = addDays(tp.from!, off);
        const score = (load.get(day) ?? 0) + (weekday(day) >= 5 ? WEEKEND_WEIGHT : 0) + Math.abs(off - target) * 0.1;
        if (score < bestScore) {
          bestScore = score;
          best = off;
        }
      }
      if (best < 0) best = Math.min(prev, length - 1);
      prev = best;
      put(def.slug, i.id, addDays(tp.from!, best));
    });
  }
  return out;
}

/** Every item on its day, by ISO date: the given day, or the one it was moved to. */
export function planByDay(defs: readonly RoadmapDef[], auto: Map<string, Map<string, string>>, moved: Record<string, RoadmapDays>): Map<string, Planned[]> {
  const byDay = new Map<string, Planned[]>();
  for (const def of defs)
    for (const topic of def.topics)
      for (const item of topic.items) {
        const own = moved[def.slug]?.[item.id];
        const day = own ?? auto.get(def.slug)?.get(item.id);
        if (!day) continue;
        const list = byDay.get(day) ?? [];
        list.push({ def, topic, item, day, area: item.tag ?? def.area ?? "life", moved: !!own && own !== auto.get(def.slug)?.get(item.id) });
        byDay.set(day, list);
      }
  return byDay;
}
/** Today on the device's clock (not UTC, so a late evening is still today), as an ISO date. */
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The items on the days from `start` to `end`, both included, in day order. */
export function plannedBetween(byDay: Map<string, Planned[]>, start: string, end: string): Planned[] {
  return [...byDay.entries()]
    .filter(([d]) => d >= start && d <= end)
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([, list]) => list);
}

/**
 * Days for `count` items carried into the month starting `start` (the month review's "move to next month"): each
 * goes to the least busy weekday of the month's first two weeks, counting what `load` says is there already and
 * what was carried before it, so they start the month rather than pile on its first day. Days come back in order,
 * so the items keep theirs.
 */
export function carryDays(count: number, start: string, load: (day: string) => number): string[] {
  const days = Array.from({ length: 14 }, (_, i) => addDays(start, i)).filter((d) => weekday(d) < 5);
  const added = new Map<string, number>();
  const out: string[] = [];
  for (let k = 0; k < count; k++) {
    let best = days[0];
    let least = Infinity;
    for (const d of days) {
      const n = load(d) + (added.get(d) ?? 0);
      if (n < least) [best, least] = [d, n];
    }
    added.set(best, (added.get(best) ?? 0) + 1);
    out.push(best);
  }
  return out.sort();
}
