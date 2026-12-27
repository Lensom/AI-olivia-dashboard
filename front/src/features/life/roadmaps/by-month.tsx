"use client";

/*
 * Roadmaps → By month: everything all the roadmaps hold for one month in one place, so "what is there to do in
 * January" doesn't take four tabs. An item belongs to the month its day is in (schedule.ts: the day it was given, or
 * the one it was moved to), the same in the list and the calendar, so both count the same items. Ticks are the same
 * progress the tabs show.
 */

import Link from "next/link";
import { useMemo, useState } from "react";
import { BoardItems, Chip, topicPeriod, type BoardProgress, type BoardTopic } from "@/features/shared/roadmap-board";
import { CalendarIcon, ListIcon } from "@/components/layout/icons";
import { ROADMAPS } from "@/features/life/roadmaps";
import { RHYTHM } from "@/features/life/roadmaps/habits";
import { useCareer } from "@/features/life/career/store";
import { useTasks } from "@/features/life/tasks";
import { RoadmapCalendar } from "@/features/life/roadmaps/calendar";
import { MonthReview } from "@/features/life/roadmaps/month-review";
import { MonthOutcome } from "@/features/life/roadmaps/outcome";
import { autoDays, localDay, planByDay, plannedBetween, type Planned } from "@/features/life/roadmaps/schedule";
import { useRoadmapProgress, withFollows, type RoadmapDef } from "@/features/life/roadmaps/types";
import { useLocale, useT } from "@/lib/i18n";
import { MonthSkeleton } from "@/components/skeletons/life";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";

type View = "list" | "calendar";
const VIEW_KEY = "olivia.roadmaps.view";

type Month = { key: string; start: string; end: string };

const monthOf = (ym: string): Month => {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { key: ym, start: `${ym}-01`, end: `${ym}-${String(last).padStart(2, "0")}` };
};

/** Every month from the first topic's start to the last one's end. */
function monthsOf(defs: readonly RoadmapDef[]): Month[] {
  const dates = defs.flatMap((d) => d.topics.flatMap((tp) => [tp.from, tp.to])).filter((x): x is string => !!x).sort();
  if (!dates.length) return [];
  const out: Month[] = [];
  let [y, m] = dates[0].slice(0, 7).split("-").map(Number);
  const last = dates[dates.length - 1].slice(0, 7);
  for (;;) {
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    out.push(monthOf(ym));
    if (ym >= last) return out;
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
}

const span = (tp: BoardTopic) => (tp.from && tp.to ? Date.parse(tp.to) - Date.parse(tp.from) : Infinity);

/** Planned items back as each roadmap's topics, holding only those items: a topic's short ones first. */
function sectionsOf(planned: readonly Planned[]) {
  return ROADMAPS.map(({ def, href }) => {
    const ids = new Set(planned.filter((p) => p.def.slug === def.slug).map((p) => p.item.id));
    const topics = def.topics
      .filter((tp) => tp.items.some((i) => ids.has(i.id)))
      .sort((a, b) => span(a) - span(b))
      .map((tp) => ({ ...tp, items: tp.items.filter((i) => ids.has(i.id)) }));
    return { def, href, topics };
  }).filter((s) => s.topics.length);
}

function TopicBlock({ def, tp, progress, onChange }: { def: RoadmapDef; tp: BoardTopic; progress: BoardProgress; onChange: (p: BoardProgress) => void }) {
  const t = useT();
  const locale = useLocale();
  const period = topicPeriod(tp, locale, t("All year"));
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <h3 className="text-sm font-semibold text-ink">{tp.title}</h3>
        {period ? <span className="rounded-md bg-well px-1.5 py-0.5 text-[11px] font-semibold text-ink-2">{period}</span> : null}
        {tp.when ? <span className="text-xs text-subtle">{tp.when}</span> : null}
      </div>
      <BoardItems items={tp.items} look={tp.look} tags={def.tags} progress={progress} onChange={onChange} />
    </div>
  );
}

function RoadmapSection({
  def,
  href,
  topics,
  progress,
  onChange,
}: {
  def: RoadmapDef;
  href: string;
  topics: BoardTopic[];
  progress: BoardProgress;
  onChange: (p: BoardProgress) => void;
}) {
  const t = useT();
  const items = topics.flatMap((tp) => tp.items);
  const done = items.filter((i) => progress[i.id] === 2).length;
  return (
    <section className={`${card} space-y-4`} aria-label={t(def.label)}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-lg font-semibold text-ink">{t(def.label)}</h2>
        <span className="font-mono text-xs tabular-nums text-subtle">
          {done}/{items.length}
        </span>
        <Link href={href} className="ml-auto text-xs font-medium text-ink-2 hover:text-ink">
          {t("Open the roadmap")} →
        </Link>
      </div>
      {topics.map((tp) => (
        <TopicBlock key={tp.key} def={def} tp={tp} progress={progress} onChange={onChange} />
      ))}
    </section>
  );
}

export function RoadmapsByMonth() {
  const t = useT();
  const locale = useLocale();
  const { doc, error, save, moveTo, moveMany, markWeek } = useRoadmapProgress();
  const board = useTasks();
  const career = useCareer();
  const defs = useMemo(() => ROADMAPS.map((r) => r.def), []);
  const months = useMemo(() => monthsOf(defs), [defs]);
  const auto = useMemo(() => autoDays(defs), [defs]);
  const moved = doc?.days;
  const byDay = useMemo(() => planByDay(defs, auto, moved ?? {}), [defs, auto, moved]);
  const [today] = useState(() => localDay());
  // This month while the roadmaps run; before they start, the first one, and after, the last.
  const [picked, setPicked] = useState(() => months.find((mo) => mo.start <= today && today <= mo.end)?.key ?? (months[0] && today < months[0].start ? months[0].key : months[months.length - 1]?.key));
  const [mustOnly, setMustOnly] = useState(false);
  const [hideDone, setHideDone] = useState(false);
  const [showEarlier, setShowEarlier] = useState(false);
  const [view, setView] = useState<View>(() => (typeof window !== "undefined" && window.localStorage.getItem(VIEW_KEY) === "calendar" ? "calendar" : "list"));
  const [openDay, setOpenDay] = useState<string | null>(null);

  const month = months.find((mo) => mo.key === picked);
  if (!month) return null;
  // Items that sum up another roadmap tick themselves from it (types.ts, withFollows).
  const progressOf = (def: RoadmapDef) => (doc ? withFollows(def, doc.progress) : {});
  const progressBySlug = (slug: string) => {
    if (slug === RHYTHM) return doc?.progress[RHYTHM] ?? {};
    const def = defs.find((d) => d.slug === slug);
    return def ? progressOf(def) : {};
  };
  const isDone = (p: Planned) => progressBySlug(p.def.slug)[p.item.id] === 2;
  const keepPlanned = (p: Planned) => (!mustOnly || p.item.must) && (!hideDone || !isDone(p));
  const pickView = (v: View) => {
    setView(v);
    window.localStorage.setItem(VIEW_KEY, v);
  };

  const inMonth = plannedBetween(byDay, month.start, month.end);
  const shown = sectionsOf(inMonth.filter(keepPlanned));
  const states = inMonth.map((p) => progressBySlug(p.def.slug)[p.item.id] ?? 0);
  const done = states.filter((s) => s === 2).length;
  const doing = states.filter((s) => s === 1).length;
  const pct = states.length ? Math.round((done / states.length) * 100) : 0;
  // What is still open on days before this month, wherever its topic was.
  const earlierItems = plannedBetween(byDay, "0000-01-01", `${month.start.slice(0, 8)}00`).filter((p) => !isDone(p));
  const earlier = sectionsOf(earlierItems);
  const name = (mo: Month, form: "long" | "short") => {
    const s = new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-US", { month: form, timeZone: "UTC" }).format(new Date(`${mo.start}T00:00:00Z`));
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  // The review opens on the month's last day and stays for months gone by.
  const next = months[months.findIndex((mo) => mo.key === month.key) + 1] ?? null;
  const reviewing = today >= month.end;

  return (
    <div className="space-y-4">
      {[...new Set([error, board.error, career.error])].map((e) => (e ? <p key={e} className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800" role="alert">{t(e)}</p> : null))}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Month")}>
          {months.map((mo) => (
            <button
              key={mo.key}
              type="button"
              aria-pressed={mo.key === picked}
              onClick={() => {
                setPicked(mo.key);
                setShowEarlier(false);
              }}
              className={`relative rounded-lg px-3 py-1.5 text-sm font-medium ${mo.key === picked ? "bg-ink text-paper" : "border border-black/10 bg-white text-ink-2 hover:bg-surface"}`}
            >
              {name(mo, "short")}
              {mo.start <= today && today <= mo.end ? <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-600" aria-label={t("Now")} /> : null}
            </button>
          ))}
        </div>
        <div className="ml-auto flex rounded-full border border-black/10 bg-white p-0.5" role="group" aria-label={t("View")}>
          {(["list", "calendar"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => pickView(v)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${view === v ? "bg-ink text-paper" : "text-ink-2 hover:bg-surface"}`}
            >
              {v === "calendar" ? <CalendarIcon className="h-4 w-4" /> : <ListIcon className="h-4 w-4" />}
              {t(v === "calendar" ? "Calendar" : "List")}
            </button>
          ))}
        </div>
      </div>

      <section className={`${card} sticky top-2 z-10 space-y-3`} aria-label={t("Progress")}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div>
            <p className="text-lg font-semibold text-ink">
              {name(month, "long")} {month.key.slice(0, 4)}
            </p>
            <p className="text-3xl font-semibold tabular-nums text-ink">{pct}%</p>
          </div>
          <div className="min-w-[180px] flex-1">
            <div className="flex h-2.5 overflow-hidden rounded-full bg-well" aria-hidden>
              <span className="block h-full bg-emerald-600" style={{ width: `${(done / (states.length || 1)) * 100}%` }} />
              <span className="block h-full bg-amber-400" style={{ width: `${(doing / (states.length || 1)) * 100}%` }} />
            </div>
            <p className="mt-1 text-xs tabular-nums text-muted">{t("Done {d} of {n} · in progress {p}", { d: done, n: states.length, p: doing })}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Chip on={mustOnly} onClick={() => setMustOnly(!mustOnly)}>{t("Must-have only")}</Chip>
            <Chip on={hideDone} onClick={() => setHideDone(!hideDone)}>{t("Hide done")}</Chip>
            {earlierItems.length ? (
              <Chip on={showEarlier} onClick={() => setShowEarlier(!showEarlier)}>
                {t("{n} left from earlier months", { n: earlierItems.length })}
              </Chip>
            ) : null}
          </div>
        </div>
      </section>

      <MonthOutcome monthKey={month.key} />

      {doc && reviewing && inMonth.length ? (
        <MonthReview
          monthName={name(month, "long")}
          nextName={next ? name(next, "long") : null}
          nextStart={next?.start ?? null}
          open={inMonth.filter((p) => !isDone(p))}
          total={inMonth.length}
          load={(day) => byDay.get(day)?.length ?? 0}
          onMove={moveMany}
        />
      ) : null}

      {!doc ? (
        error ? null : <MonthSkeleton view={view} />
      ) : (
        <>
          {showEarlier ? (
            <div className="space-y-4 rounded-2xl bg-rose-50/60 p-2 sm:p-3">
              <p className="px-2 pt-1 text-sm font-semibold text-rose-800">{t("Left from earlier months")}</p>
              {earlier.map(({ def, href, topics }) => (
                <RoadmapSection key={def.slug} def={def} href={href} topics={topics} progress={progressOf(def)} onChange={(p) => save(def.slug, p)} />
              ))}
            </div>
          ) : null}
          {view === "calendar" ? (
            <RoadmapCalendar
              start={month.start}
              end={month.end}
              today={today}
              byDay={byDay}
              progressOf={progressBySlug}
              keep={keepPlanned}
              weeks={doc.weeks}
              tasks={board.doc.tasks}
              onTasks={(change) => void board.edit(change)}
              openDay={openDay}
              onOpenDay={setOpenDay}
              onProgress={save}
              onMove={moveTo}
              onMarkWeek={markWeek}
            />
          ) : shown.length ? (
            shown.map(({ def, href, topics }) => (
              <RoadmapSection key={def.slug} def={def} href={href} topics={topics} progress={progressOf(def)} onChange={(p) => save(def.slug, p)} />
            ))
          ) : (
            <p className="text-sm text-subtle">{inMonth.length ? t("Nothing left here with these filters.") : t("Nothing planned for this month.")}</p>
          )}
        </>
      )}
    </div>
  );
}
