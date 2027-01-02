"use client";

/*
 * A roadmap as the Roadmaps page shows it: topics on a line, each with items to click through not started → in
 * progress → done, a progress bar on top and must-have / hide done filters. Progress is item id → 1 in progress /
 * 2 done; the caller stores it.
 */

import { useMemo, useState } from "react";
import { useLocale, useT } from "@/lib/i18n";

/** Tailwind classes for a topic: its dot on the line, its label and the border of a must-have item. */
export type BoardLook = { label: string; dot: string; tag: string; must: string };

/** A label an item can carry (an area of life), with its own colours; also a filter when a roadmap has them. */
export type BoardTag = { label: string; tag: string };

export type BoardItem = {
  id: string;
  name: string;
  hint: string;
  must: boolean;
  tag?: string;
  /** Its own day (ISO), for a check that belongs to a date; others are spread over their topic's days. */
  on?: string;
  /**
   * A summary of another roadmap's items (the year plan's "Start the sport programme"): it ticks itself from them,
   * done when they all are and in progress once any has begun, and isn't clicked. `label` names that roadmap.
   */
  follows?: { slug: string; ids: string[]; label: string; /** How many of them make it done; all when absent. */ need?: number };
};

export type BoardTopic = {
  key: string;
  title: string;
  look: BoardLook;
  /** As planned, in words. */
  when: string;
  /** The planned days as ISO dates, for "Now": none for something done alongside everything. */
  from?: string;
  to?: string;
  why: string;
  items: BoardItem[];
  /** What the dot on the line shows instead of the topic's position (the month's number, say). */
  mark?: string;
  /** Habits kept through the whole period: a calendar puts them at its start, where they begin, not spread out. */
  ongoing?: boolean;
};

export type BoardProgress = Record<string, 1 | 2>;

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";
const STATE_LABEL = ["Not started", "In progress", "Done"] as const;

const lastDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
};

/**
 * A topic's dates in words, for its label: "Січень", "Квітень – Червень", "1–7 січня", or "All year" for a whole
 * year. Whole months are named alone; anything else is days and months. Null for a topic without dates.
 */
export function topicPeriod(tp: Pick<BoardTopic, "from" | "to">, locale: string, allYear: string): string | null {
  if (!tp.from || !tp.to) return null;
  const tag = locale === "uk" ? "uk-UA" : "en-US";
  const a = new Date(`${tp.from}T00:00:00Z`);
  const b = new Date(`${tp.to}T00:00:00Z`);
  const wholeMonths = a.getUTCDate() === 1 && b.getUTCDate() === lastDay(tp.to);
  if (wholeMonths && a.getUTCMonth() === 0 && b.getUTCMonth() === 11 && a.getUTCFullYear() === b.getUTCFullYear()) return allYear;
  if (wholeMonths) {
    const name = (d: Date) => {
      const s = new Intl.DateTimeFormat(tag, { month: "long", timeZone: "UTC" }).format(d);
      return s.charAt(0).toUpperCase() + s.slice(1);
    };
    return a.getUTCMonth() === b.getUTCMonth() ? name(a) : `${name(a)} – ${name(b)}`;
  }
  return new Intl.DateTimeFormat(tag, { day: "numeric", month: "long", timeZone: "UTC" }).formatRange(a, b);
}

export const isNowTopic = (tp: BoardTopic, day: string) => !!tp.from && !!tp.to && tp.from <= day && day <= tp.to;

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`rounded-full border px-3 py-1 text-xs font-medium ${on ? "border-ink bg-ink text-paper" : "border-black/10 bg-white text-ink-2 hover:bg-surface"}`}
    >
      {children}
    </button>
  );
}

/** One click: in progress; two: done; three: back to not started. */
export function cycleProgress(progress: BoardProgress, id: string): BoardProgress {
  const next = { ...progress };
  const s = ((next[id] ?? 0) + 1) % 3;
  if (s) next[id] = s as 1 | 2;
  else delete next[id];
  return next;
}

/** A topic's items as cards to click through not started → in progress → done. */
export function BoardItems({
  items,
  look,
  tags,
  progress,
  onChange,
}: {
  items: BoardItem[];
  look: BoardLook;
  tags?: Record<string, BoardTag>;
  progress: BoardProgress;
  onChange: (next: BoardProgress) => void;
}) {
  const t = useT();
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((i) => {
        const s = progress[i.id] ?? 0;
        const itemTag = i.tag ? tags?.[i.tag] : undefined;
        const box = `flex min-w-0 items-start gap-2.5 rounded-lg border-[1.5px] px-3 py-2 text-left transition ${
          s === 2 ? "border-emerald-500 bg-emerald-50" : s === 1 ? "border-amber-400 bg-amber-50" : i.must ? `${look.must} bg-white` : "border-black/10 bg-white"
        }`;
        const body = (
          <>
            <span
              aria-hidden
              className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded border-[1.5px] text-xs font-bold ${
                s === 2 ? "border-emerald-600 bg-emerald-600 text-on-strong" : s === 1 ? "border-amber-500 text-amber-600" : "border-faint"
              }`}
            >
              {s === 2 ? "✓" : s === 1 ? "…" : ""}
            </span>
            <span className="min-w-0">
              <span className={`block text-sm font-semibold leading-snug text-ink ${s === 2 ? "line-through decoration-emerald-600/60" : ""}`}>
                {i.name}
                {!i.must ? <span className="ml-1.5 text-[10px] font-medium text-subtle">{t("bonus")}</span> : null}
              </span>
              {i.hint ? <span className="mt-0.5 block text-xs leading-snug text-muted">{i.hint}</span> : null}
              {i.follows ? <span className="mt-0.5 block text-[11px] leading-snug text-subtle">{t("Ticks itself from {name}", { name: t(i.follows.label) })}</span> : null}
              {itemTag ? <span className={`mt-1 inline-block rounded px-1.5 py-px text-[10.5px] font-semibold ${itemTag.tag}`}>{itemTag.label}</span> : null}
            </span>
          </>
        );
        // A summary of another roadmap ticks itself from it, so it isn't a button.
        if (i.follows)
          return (
            <div key={i.id} className={box} aria-label={`${i.name}: ${t(STATE_LABEL[s])}`}>
              {body}
            </div>
          );
        return (
          <button key={i.id} type="button" onClick={() => onChange(cycleProgress(progress, i.id))} aria-label={`${i.name}: ${t(STATE_LABEL[s])}`} className={`${box} hover:shadow-sm`}>
            {body}
          </button>
        );
      })}
    </div>
  );
}

export function RoadmapBoard({
  topics,
  progress,
  onChange,
  tags,
  lead,
  finish,
  dates = false,
}: {
  topics: BoardTopic[];
  progress: BoardProgress;
  onChange: (next: BoardProgress) => void;
  tags?: Record<string, BoardTag>;
  lead?: string;
  finish?: string;
  /** Show each topic's dates as a label before its title (for roadmaps whose topics are months). */
  dates?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const [mustOnly, setMustOnly] = useState(false);
  const [hideDone, setHideDone] = useState(false);
  const [tag, setTag] = useState<string | null>(null);
  const [day] = useState(() => new Date().toISOString().slice(0, 10));

  const totals = useMemo(() => {
    const all = topics.flatMap((tp) => tp.items);
    const must = all.filter((i) => i.must);
    return {
      total: all.length,
      done: all.filter((i) => progress[i.id] === 2).length,
      doing: all.filter((i) => progress[i.id] === 1).length,
      mustDone: must.filter((i) => progress[i.id] === 2).length,
      must: must.length,
    };
  }, [topics, progress]);
  const pct = totals.total ? Math.round((totals.done / totals.total) * 100) : 0;
  // Only the tags some item uses, in the order they're listed.
  const usedTags = tags ? Object.entries(tags).filter(([k]) => topics.some((tp) => tp.items.some((i) => i.tag === k))) : [];

  return (
    <div className="space-y-5">
      {lead ? <p className="max-w-3xl text-sm text-muted">{lead}</p> : null}
      <section className={`${card} sticky top-2 z-10 space-y-3`} aria-label={t("Progress")}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-3xl font-semibold tabular-nums text-ink">{pct}%</p>
          <div className="min-w-[180px] flex-1">
            <div className="flex h-2.5 overflow-hidden rounded-full bg-well" aria-hidden>
              <span className="block h-full bg-emerald-600" style={{ width: `${(totals.done / (totals.total || 1)) * 100}%` }} />
              <span className="block h-full bg-amber-400" style={{ width: `${(totals.doing / (totals.total || 1)) * 100}%` }} />
            </div>
            <p className="mt-1 text-xs tabular-nums text-muted">
              {t("Done {d} of {n} · in progress {p}", { d: totals.done, n: totals.total, p: totals.doing })} · {t("must-have {d} of {n}", { d: totals.mustDone, n: totals.must })}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Chip on={mustOnly} onClick={() => setMustOnly(!mustOnly)}>{t("Must-have only")}</Chip>
            <Chip on={hideDone} onClick={() => setHideDone(!hideDone)}>{t("Hide done")}</Chip>
          </div>
        </div>
        {usedTags.length ? (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Areas")}>
            <Chip on={tag === null} onClick={() => setTag(null)}>{t("All")}</Chip>
            {usedTags.map(([k, v]) => (
              <Chip key={k} on={tag === k} onClick={() => setTag(tag === k ? null : k)}>
                {v.label}
              </Chip>
            ))}
          </div>
        ) : null}
      </section>

      <ol className="relative space-y-6 pl-9 before:absolute before:bottom-2 before:left-[11px] before:top-2 before:w-0.5 before:bg-line">
        {topics.map((tp, n) => {
          const done = tp.items.filter((i) => progress[i.id] === 2).length;
          const complete = done === tp.items.length;
          const now = isNowTopic(tp, day);
          const period = dates ? topicPeriod(tp, locale, t("All year")) : null;
          const items = tp.items.filter((i) => (!mustOnly || i.must) && (!hideDone || progress[i.id] !== 2) && (!tag || i.tag === tag));
          // A topic with nothing of the chosen area is left out rather than shown empty.
          if (tag && !items.length) return null;
          return (
            <li key={tp.key} className="relative">
              <span
                className={`absolute -left-9 top-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 bg-white font-mono text-[11px] font-bold ${tp.look.dot} ${complete ? "!bg-current" : ""}`}
                aria-hidden
              >
                <span className={complete ? "text-on-strong" : ""}>{complete ? "✓" : (tp.mark ?? n)}</span>
              </span>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                {period ? <span className={`rounded-md px-2 py-0.5 text-sm font-semibold ${now ? "bg-ink text-paper" : "bg-well text-ink"}`}>{period}</span> : null}
                <h2 className="text-lg font-semibold text-ink">{tp.title}</h2>
                <span className={`rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${tp.look.tag}`}>{tp.look.label}</span>
                {now ? <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-semibold text-paper">{t("Now")}</span> : null}
                {tp.when ? <span className="text-xs text-subtle">{tp.when}</span> : null}
                <span className="ml-auto font-mono text-xs tabular-nums text-subtle">
                  {done}/{tp.items.length}
                </span>
              </div>
              {tp.why ? <p className="mb-2.5 mt-1 max-w-3xl text-sm text-muted">{tp.why}</p> : <div className="mb-2.5" />}
              {items.length ? (
                <BoardItems items={items} look={tp.look} tags={tags} progress={progress} onChange={onChange} />
              ) : (
                <p className="text-xs text-subtle">{t("Nothing left here with these filters.")}</p>
              )}
            </li>
          );
        })}
      </ol>
      {finish ? <p className="max-w-3xl border-t border-black/5 pt-4 text-sm font-medium text-ink-2">{finish}</p> : null}
    </div>
  );
}
