"use client";

/*
 * Home → Today: the roadmaps' items on today's calendar day (schedule.ts), to tick where you look every day, with the
 * tasks for the day, Career's steps and the week's rhythm, on training days the workout, and on Sundays the week's
 * habit review. Before the roadmaps start, or on a day with nothing, it shows the next day that has something. What is still open from earlier days is counted, with the way to the calendar.
 */

import Link from "next/link";
import { useMemo, useState } from "react";
import { ROADMAPS } from "@/features/life/roadmaps";
import { byArea, PlannedRow } from "@/features/life/roadmaps/calendar";
import { AREAS } from "@/features/life/roadmaps/areas";
import { addDays, autoDays, localDay, planByDay, plannedBetween } from "@/features/life/roadmaps/schedule";
import { useRoadmapProgress, withFollows } from "@/features/life/roadmaps/types";
import { stepsOn } from "@/features/life/career/plan";
import { useCareer } from "@/features/life/career/store";
import { DayPlan } from "@/features/life/roadmaps/day-plan";
import { RHYTHM, rhythmId, rhythmOn } from "@/features/life/roadmaps/habits";
import { tasksOn, useTasks } from "@/features/life/tasks";
import { workoutId, workoutOn } from "@/features/life/roadmaps/training";
import { DayWorkout } from "@/features/life/roadmaps/workout";
import { hasReview, WeekReview } from "@/features/life/roadmaps/week-review";
import { useLocale, useT } from "@/lib/i18n";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";

export function HomeRoadmaps() {
  const t = useT();
  const locale = useLocale();
  const { doc, error, save, markWeek } = useRoadmapProgress();
  const board = useTasks();
  const career = useCareer();
  const defs = useMemo(() => ROADMAPS.map((r) => r.def), []);
  const auto = useMemo(() => autoDays(defs), [defs]);
  const moved = doc?.days;
  const byDay = useMemo(() => planByDay(defs, auto, moved ?? {}), [defs, auto, moved]);
  const [today] = useState(() => localDay());
  if (!doc) return null;

  const progressOf = (slug: string) => {
    if (slug === RHYTHM) return doc.progress[RHYTHM] ?? {};
    const def = defs.find((d) => d.slug === slug);
    return def ? withFollows(def, doc.progress) : {};
  };
  // Today, or the next day that has something (before the year starts, its first day).
  const day = byDay.has(today) || hasReview(today) || workoutOn(today) || rhythmOn(today).length || stepsOn(today).length || tasksOn(board.doc.tasks, today, true).length ? today : ([...byDay.keys()].filter((d) => d > today).sort()[0] ?? today);
  const items = byDay.get(day) ?? [];
  const review = hasReview(day);
  const tasks = tasksOn(board.doc.tasks, day, day === today);
  const rhythm = rhythmOn(day);
  const steps = career.loaded ? stepsOn(day) : [];
  if (!items.length && !review && !workoutOn(day) && !tasks.length && !rhythm.length && !steps.length) return null;
  // The workout counts with the day's items; a test is among them already.
  const w = workoutOn(day);
  const workout = !!w && w.kind !== "test";
  const total = items.length + (workout ? 1 : 0) + tasks.length + rhythm.length + steps.length;
  const done =
    items.filter((p) => progressOf(p.def.slug)[p.item.id] === 2).length +
    (workout && progressOf("sport")[workoutId(day)] === 2 ? 1 : 0) +
    tasks.filter((x) => x.status === "completed").length +
    rhythm.filter((h) => progressOf(RHYTHM)[rhythmId(h, day)] === 2).length +
    steps.filter((x) => career.data.checks[x.id]).length;
  const problem = error ?? board.error ?? career.error;
  const overdue = plannedBetween(byDay, "0000-01-01", addDays(today, -1)).filter((p) => progressOf(p.def.slug)[p.item.id] !== 2).length;
  const date = new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-US", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

  return (
    <section className={card} aria-label={t(day === today ? "Today" : "Next day with a plan")}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-lg font-semibold text-ink">{t(day === today ? "Today" : "Next day with a plan")}</h2>
        <span className="text-sm text-muted first-letter:uppercase">{date}</span>
        {total ? (
          <span className="ml-auto text-sm font-semibold tabular-nums text-ink">
            {done}/{total}
          </span>
        ) : null}
      </div>
      {total ? (
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-black/5">
          <span className="block h-full w-full origin-left bg-emerald-600 transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${done / total})` }} />
        </span>
      ) : null}
      <div className="mt-3 space-y-3">
        {review ? <WeekReview sunday={day} weeks={doc.weeks} onMark={markWeek} /> : null}
        <DayWorkout day={day} progress={progressOf("sport")} onProgress={save} />
        <DayPlan day={day} tasks={tasks} progress={progressOf(RHYTHM)} onProgress={save} onTasks={(change) => void board.edit(change)} columns="md:grid-cols-2" />
        {byArea(items, progressOf).map(({ area, list }) => (
          <div key={area} className="space-y-1.5">
            <h3 className={`inline-block rounded px-1.5 py-0.5 text-xs font-semibold ${AREAS[area]?.tag ?? "bg-well text-ink-2"}`}>{AREAS[area]?.label ?? area}</h3>
            <ul className="grid gap-1.5 md:grid-cols-2">
              {list.map((p) => (
                <PlannedRow key={`${p.def.slug}:${p.item.id}`} p={p} progress={progressOf(p.def.slug)} onProgress={save} />
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-black/5 pt-3 text-xs">
        {overdue ? <span className="rounded-full bg-rose-50 px-2.5 py-1 font-medium text-rose-800">{t("{n} left from earlier days", { n: overdue })}</span> : null}
        {problem ? <span className="text-rose-700">{t(problem)}</span> : null}
        <Link href="/life/roadmaps" onClick={() => window.localStorage.setItem("olivia.roadmaps.view", "calendar")} className="ml-auto font-medium text-ink-2 hover:text-ink">
          {t("Open the calendar")} →
        </Link>
      </div>
    </section>
  );
}
