"use client";

/*
 * Roadmaps → By month → Calendar: the month as weeks, each day showing how many items of each area of life it has
 * left (Спорт 2, Життя 1…) with Career's weekly steps and the week's rhythm among them, the workout, the tasks given
 * that day, and each Sunday the week's habits to review. A day opens a dialog with its items to tick, the same three
 * states and the same progress as everywhere else, and to move an item to another day. Where the items' days come from
 * is schedule.ts.
 */

import { useEffect, useMemo } from "react";
import { cycleProgress, type BoardProgress } from "@/features/shared/roadmap-board";
import { AREAS } from "@/features/life/roadmaps/areas";
import { addDays, weekday, type Planned } from "@/features/life/roadmaps/schedule";
import type { HabitWeeks } from "@/features/life/roadmaps/types";
import { workoutId, workoutOn, workoutTitle } from "@/features/life/roadmaps/training";
import { DayWorkout } from "@/features/life/roadmaps/workout";
import { RHYTHM, rhythmId, rhythmOn } from "@/features/life/roadmaps/habits";
import { stepsOn } from "@/features/life/career/plan";
import { useCareer } from "@/features/life/career/store";
import { DayPlan } from "@/features/life/roadmaps/day-plan";
import { tasksOn, type Task, type TaskBoard } from "@/features/life/tasks";
import { hasReview, reviewLeft, WeekReview } from "@/features/life/roadmaps/week-review";
import { useLocale, useT } from "@/lib/i18n";

const AREA_ORDER = Object.keys(AREAS);
const areaRank = (a: string) => (AREA_ORDER.includes(a) ? AREA_ORDER.indexOf(a) : AREA_ORDER.length);
const STATE_LABEL = ["Not started", "In progress", "Done"] as const;
/** Areas a day cell names before the rest become "+N". */
const SHOWN_AREAS = 5;

type Filter = (p: Planned) => boolean;
type ProgressOf = (slug: string) => BoardProgress;

export type CalendarProps = {
  /** The month as its first and last ISO days. */
  start: string;
  end: string;
  today: string;
  byDay: Map<string, Planned[]>;
  progressOf: ProgressOf;
  /** Must-have only and hide done, as the list applies them. */
  keep: Filter;
  weeks: HabitWeeks;
  tasks: Task[];
  onTasks: (change: (d: TaskBoard) => TaskBoard) => void;
  openDay: string | null;
  onOpenDay: (day: string | null) => void;
  onProgress: (slug: string, next: BoardProgress) => void;
  onMove: (slug: string, id: string, day: string | null) => void;
  onMarkWeek: (sunday: string, habit: string, mark: 0 | 1 | null) => void;
};

/** A day's items by area, in the areas' order. */
export function byArea(items: Planned[], progressOf: ProgressOf) {
  const groups = new Map<string, Planned[]>();
  for (const p of items) groups.set(p.area, [...(groups.get(p.area) ?? []), p]);
  return [...groups.entries()]
    .sort(([a], [b]) => areaRank(a) - areaRank(b))
    .map(([area, list]) => ({ area, list, open: list.filter((p) => progressOf(p.def.slug)[p.item.id] !== 2).length }));
}

/**
 * One planned item to tick, with where it comes from; with `onMove`, the date field to move it. One that sums up
 * another roadmap ticks itself from it, so it isn't a button.
 */
export function PlannedRow({ p, progress, onProgress, onMove }: { p: Planned; progress: BoardProgress; onProgress: (slug: string, next: BoardProgress) => void; onMove?: CalendarProps["onMove"] }) {
  const t = useT();
  const s = progress[p.item.id] ?? 0;
  const head = (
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
          {p.item.name}
          {!p.item.must ? <span className="ml-1.5 text-[10px] font-medium text-subtle">{t("bonus")}</span> : null}
        </span>
        {p.item.hint ? <span className="mt-0.5 block text-xs leading-snug text-muted">{p.item.hint}</span> : null}
        {p.item.follows ? <span className="mt-0.5 block text-[11px] leading-snug text-subtle">{t("Ticks itself from {name}", { name: t(p.item.follows.label) })}</span> : null}
      </span>
    </>
  );
  const headClass = "flex w-full min-w-0 items-start gap-2.5 px-3 pt-2 text-left";
  return (
    <li className={`rounded-lg border-[1.5px] ${s === 2 ? "border-emerald-500 bg-emerald-50" : s === 1 ? "border-amber-400 bg-amber-50" : "border-black/10 bg-white"}`}>
      {p.item.follows ? (
        <div className={headClass} aria-label={`${p.item.name}: ${t(STATE_LABEL[s])}`}>
          {head}
        </div>
      ) : (
        <button type="button" onClick={() => onProgress(p.def.slug, cycleProgress(progress, p.item.id))} aria-label={`${p.item.name}: ${t(STATE_LABEL[s])}`} className={headClass}>
          {head}
        </button>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 pb-2 pl-[2.6rem] pt-1 text-[11px] text-subtle">
        <span>
          {t(p.def.label)} · {p.topic.title}
        </span>
        {onMove ? (
          <>
            <label className="ml-auto flex items-center gap-1.5">
              <span>{p.moved ? t("Moved to") : t("Move to day")}</span>
              <input
                type="date"
                value={p.day}
                onChange={(e) => e.target.value && onMove(p.def.slug, p.item.id, e.target.value)}
                className="rounded border border-black/10 bg-white px-1.5 py-0.5 text-[16px] text-ink-2 sm:text-xs"
              />
            </label>
            {p.moved ? (
              <button type="button" onClick={() => onMove(p.def.slug, p.item.id, null)} className="font-medium text-ink-2 hover:text-ink">
                {t("Back to its day")}
              </button>
            ) : null}
          </>
        ) : null}
      </div>
    </li>
  );
}

function DayCell({
  day,
  inMonth,
  today,
  items,
  weeks,
  tasks,
  progressOf,
  onOpen,
}: {
  day: string;
  inMonth: boolean;
  today: string;
  items: Planned[];
  weeks: HabitWeeks;
  tasks: Task[];
  progressOf: ProgressOf;
  onOpen: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const { checks } = useCareer().data;
  // The roadmaps' steps, Career's and the day's rhythm, counted together by area.
  const ticks = progressOf(RHYTHM);
  const counts = new Map(byArea(items, progressOf).map((g) => [g.area, { all: g.list.length, open: g.open }]));
  const rhythm = inMonth ? rhythmOn(day) : [];
  const steps = inMonth ? stepsOn(day) : [];
  const count = (area: string, done: boolean) => {
    const c = counts.get(area) ?? { all: 0, open: 0 };
    counts.set(area, { all: c.all + 1, open: c.open + (done ? 0 : 1) });
  };
  for (const h of rhythm) count(h.area, ticks[rhythmId(h, day)] === 2);
  for (const x of steps) count("nl", !!checks[x.id]);
  const groups = [...counts].map(([area, c]) => ({ area, ...c })).sort((a, b) => areaRank(a.area) - areaRank(b.area));
  const tasksLeft = tasks.filter((x) => x.status !== "completed").length;
  const review = inMonth && hasReview(day);
  const left = review ? reviewLeft(day, weeks) : 0;
  // A test is a step of Sport's, so it is among the items already.
  const w = inMonth ? workoutOn(day) : null;
  const workout = w && w.kind !== "test" ? w : null;
  const trained = progressOf("sport")[workoutId(day)] === 2;
  const open = groups.reduce((n, g) => n + g.open, 0) + (left ? 1 : 0) + (workout && !trained ? 1 : 0) + tasksLeft;
  const isToday = day === today;
  const label = new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-US", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!items.length && !review && !workout && !rhythm.length && !steps.length && !tasks.length}
      aria-label={`${label}: ${t("{n} open", { n: open })}`}
      className={`flex min-h-[64px] min-w-0 flex-col gap-1 rounded-xl border p-1.5 text-left transition sm:min-h-[112px] sm:p-2 ${
        inMonth ? "border-black/5 bg-white enabled:hover:border-black/15 enabled:hover:shadow-sm" : "border-transparent bg-transparent opacity-45"
      } ${isToday ? "ring-2 ring-ink/80" : ""}`}
    >
      <span className="flex items-center justify-between">
        <span className={`text-sm font-semibold tabular-nums ${weekday(day) >= 5 ? "text-muted" : "text-ink"}`}>{Number(day.slice(8))}</span>
        {/* On a phone there is room only for the count; the areas show from sm up. */}
        {open ? <span className="rounded-full bg-ink px-1.5 text-[10px] font-semibold tabular-nums text-paper sm:hidden">{open}</span> : null}
      </span>
      <span className="hidden min-w-0 flex-col gap-0.5 sm:flex">
        {review ? (
          <span className={`flex min-w-0 items-center justify-between gap-1 rounded px-1 py-px text-[11px] font-medium ${left ? AREAS.review.tag : "text-subtle line-through"}`}>
            <span className="truncate">{t("Week review")}</span>
            {left ? <span className="tabular-nums">{left}</span> : null}
          </span>
        ) : null}
        {workout ? (
          <span className={`truncate rounded px-1 py-px text-[11px] font-medium ${trained ? "text-subtle line-through" : AREAS.sport.tag}`}>{workoutTitle(workout)}</span>
        ) : null}
        {tasks.length ? (
          <span className={`flex min-w-0 items-center justify-between gap-1 rounded px-1 py-px text-[11px] font-medium ${tasksLeft ? "bg-ink text-paper" : "text-subtle line-through"}`}>
            <span className="truncate">{t("Tasks")}</span>
            <span className="tabular-nums">{tasksLeft || tasks.length}</span>
          </span>
        ) : null}
        {groups.slice(0, SHOWN_AREAS).map(({ area, all, open: areaLeft }) => (
          <span
            key={area}
            className={`flex min-w-0 items-center justify-between gap-1 rounded px-1 py-px text-[11px] font-medium ${areaLeft ? (AREAS[area]?.tag ?? "bg-well text-ink-2") : "bg-transparent text-subtle line-through"}`}
          >
            <span className="truncate">{AREAS[area]?.label ?? area}</span>
            <span className="tabular-nums">{areaLeft || all}</span>
          </span>
        ))}
        {groups.length > SHOWN_AREAS ? <span className="px-1 text-[11px] text-subtle">+{groups.length - SHOWN_AREAS}</span> : null}
      </span>
    </button>
  );
}

function DayDialog({
  day,
  items,
  weeks,
  tasks,
  onTasks,
  progressOf,
  onProgress,
  onMove,
  onMarkWeek,
  onDay,
}: {
  day: string;
  items: Planned[];
  weeks: HabitWeeks;
  tasks: Task[];
  onTasks: CalendarProps["onTasks"];
  progressOf: ProgressOf;
  onProgress: CalendarProps["onProgress"];
  onMove: CalendarProps["onMove"];
  onMarkWeek: CalendarProps["onMarkWeek"];
  onDay: (day: string | null) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const title = new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-US", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDay(null);
      // Arrows walk the days, unless a date field has the focus.
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowLeft") onDay(addDays(day, -1));
      if (e.key === "ArrowRight") onDay(addDays(day, 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [day, onDay]);

  const nav = "rounded-full border border-black/10 px-2.5 py-1 text-sm text-ink-2 hover:bg-surface";
  const review = hasReview(day);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-scrim/40 p-4 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onDay(null)}>
      <div role="dialog" aria-modal="true" aria-label={title} className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-center gap-2">
          <button type="button" className={nav} onClick={() => onDay(addDays(day, -1))} aria-label={t("Previous day")}>
            ←
          </button>
          <h2 className="flex-1 text-center text-lg font-semibold text-ink first-letter:uppercase">{title}</h2>
          <button type="button" className={nav} onClick={() => onDay(addDays(day, 1))} aria-label={t("Next day")}>
            →
          </button>
          <button type="button" className={nav} onClick={() => onDay(null)} aria-label={t("Close")}>
            ✕
          </button>
        </div>
        {review ? <WeekReview sunday={day} weeks={weeks} onMark={onMarkWeek} /> : null}
        <DayWorkout day={day} progress={progressOf("sport")} onProgress={onProgress} />
        <DayPlan day={day} tasks={tasks} progress={progressOf(RHYTHM)} onProgress={onProgress} onTasks={onTasks} />
        {items.length
          ? byArea(items, progressOf).map(({ area, list }) => (
              <section key={area} className="space-y-1.5">
                <h3 className={`inline-block rounded px-1.5 py-0.5 text-xs font-semibold ${AREAS[area]?.tag ?? "bg-well text-ink-2"}`}>{AREAS[area]?.label ?? area}</h3>
                <ul className="space-y-1.5">
                  {list.map((p) => (
                    <PlannedRow key={`${p.def.slug}:${p.item.id}`} p={p} progress={progressOf(p.def.slug)} onProgress={onProgress} onMove={onMove} />
                  ))}
                </ul>
              </section>
            ))
          : !review && !workoutOn(day) && !tasks.length && !rhythmOn(day).length && !stepsOn(day).length ? <p className="text-sm text-subtle">{t("Nothing on this day.")}</p> : null}
      </div>
    </div>
  );
}

export function RoadmapCalendar({ start, end, today, byDay, progressOf, keep, weeks, tasks, onTasks, openDay, onOpenDay, onProgress, onMove, onMarkWeek }: CalendarProps) {
  const locale = useLocale();
  const tag = locale === "uk" ? "uk-UA" : "en-US";
  // Whole weeks, Monday first: the days of the months around stay as faded padding.
  const days = useMemo(() => {
    const first = addDays(start, -weekday(start));
    const last = addDays(end, 6 - weekday(end));
    const out: string[] = [];
    for (let d = first; d <= last; d = addDays(d, 1)) out.push(d);
    return out;
  }, [start, end]);
  const names = days.slice(0, 7).map((d) => new Intl.DateTimeFormat(tag, { weekday: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)));
  const itemsOn = (day: string) => (byDay.get(day) ?? []).filter(keep);

  return (
    <>
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {names.map((n, i) => (
          <p key={n} className={`px-1 pb-1 text-center text-xs font-medium ${i >= 5 ? "text-subtle" : "text-muted"}`}>
            {n}
          </p>
        ))}
        {days.map((d) => {
          const inMonth = d >= start && d <= end;
          return <DayCell key={d} day={d} inMonth={inMonth} today={today} items={inMonth ? itemsOn(d) : []} weeks={weeks} tasks={inMonth ? tasksOn(tasks, d) : []} progressOf={progressOf} onOpen={() => onOpenDay(d)} />;
        })}
      </div>
      {openDay ? (
        <DayDialog day={openDay} items={itemsOn(openDay)} weeks={weeks} tasks={tasksOn(tasks, openDay)} onTasks={onTasks} progressOf={progressOf} onProgress={onProgress} onMove={onMove} onMarkWeek={onMarkWeek} onDay={onOpenDay} />
      ) : null}
    </>
  );
}
