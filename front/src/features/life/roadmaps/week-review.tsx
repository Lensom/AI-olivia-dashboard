"use client";

/*
 * The Sunday review of the week's habits (habits.ts): each running habit marked kept or missed for the week from
 * Monday to that Sunday. One missed last week too is called out, by the year plan's rule: never miss twice.
 */

import { AREAS } from "@/features/life/roadmaps/areas";
import { habitsOfWeek } from "@/features/life/roadmaps/habits";
import { addDays, weekday } from "@/features/life/roadmaps/schedule";
import type { HabitWeeks } from "@/features/life/roadmaps/types";
import { useLocale, useT } from "@/lib/i18n";

/** The Sunday a review belongs to: the day itself on a Sunday, else none. */
export const isSunday = (day: string) => weekday(day) === 6;

/** How many of the week's habits are not marked yet: the review's "left" in a calendar cell. */
export function reviewLeft(sunday: string, weeks: HabitWeeks) {
  const marks = weeks[sunday] ?? {};
  return habitsOfWeek(sunday, addDays(sunday, -6)).filter((h) => marks[h.id] === undefined).length;
}

export function hasReview(sunday: string) {
  return isSunday(sunday) && habitsOfWeek(sunday, addDays(sunday, -6)).length > 0;
}

export function WeekReview({ sunday, weeks, onMark }: { sunday: string; weeks: HabitWeeks; onMark: (sunday: string, habit: string, mark: 0 | 1 | null) => void }) {
  const t = useT();
  const locale = useLocale();
  const monday = addDays(sunday, -6);
  const habits = habitsOfWeek(sunday, monday);
  if (!habits.length) return null;
  const marks = weeks[sunday] ?? {};
  const before = weeks[addDays(sunday, -7)] ?? {};
  const range = new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-US", { day: "numeric", month: "long", timeZone: "UTC" }).formatRange(
    new Date(`${monday}T00:00:00Z`),
    new Date(`${sunday}T00:00:00Z`),
  );
  const kept = habits.filter((h) => marks[h.id] === 1).length;
  const btn = (on: boolean, tone: "kept" | "missed") =>
    `rounded-full border px-2.5 py-0.5 text-xs font-medium ${
      on ? (tone === "kept" ? "border-emerald-600 bg-emerald-600 text-on-strong" : "border-rose-600 bg-rose-600 text-on-strong") : "border-black/10 bg-white text-ink-2 hover:bg-surface"
    }`;

  return (
    <section className="space-y-2 rounded-xl border border-black/5 bg-surface/60 p-3" aria-label={t("Week review")}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h3 className="text-sm font-semibold text-ink">{t("Week review")}</h3>
        <span className="text-xs text-subtle">{range}</span>
        <span className="ml-auto text-xs tabular-nums text-muted">{t("Kept {d} of {n}", { d: kept, n: habits.length })}</span>
      </div>
      <ul className="space-y-1">
        {habits.map((h) => {
          const m = marks[h.id];
          const twice = before[h.id] === 0 && m !== 1;
          const area = AREAS[h.area];
          return (
            <li key={h.id} className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-2 py-1.5 ${twice ? "bg-rose-50" : "bg-white"}`}>
              {area ? <span className={`rounded px-1.5 py-px text-[10.5px] font-semibold ${area.tag}`}>{area.label}</span> : null}
              <span className="min-w-0 flex-1 text-sm text-ink">
                {h.name}
                {twice ? <span className="ml-1.5 text-[11px] font-medium text-rose-700">{t(m === 0 ? "Missed twice in a row" : "Missed last week: don't miss twice")}</span> : null}
              </span>
              <span className="flex gap-1">
                <button type="button" aria-pressed={m === 1} onClick={() => onMark(sunday, h.id, m === 1 ? null : 1)} className={btn(m === 1, "kept")}>
                  {t("Kept")}
                </button>
                <button type="button" aria-pressed={m === 0} onClick={() => onMark(sunday, h.id, m === 0 ? null : 0)} className={btn(m === 0, "missed")}>
                  {t("Missed")}
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
