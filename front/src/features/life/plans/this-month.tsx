"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { isPast, monthName, safeColor, stepsCount, type Plans, type Year } from "@/features/life/plans/types";
import { apiFetch } from "@/lib/api";
import { useLocale, useT } from "@/lib/i18n";

/**
 * Home → this month's roadmap steps, to tick off where you look every day (the Plans page is opened rarely).
 * In December, with next year's roadmap ready and none for this one, it shows January instead. Nothing shows
 * without a roadmap. Ticking saves the whole Plans document, the same way the Plans page does.
 */
export function ThisMonthCard({ token }: { token: string | null }) {
  const t = useT();
  const locale = useLocale();
  const [doc, setDoc] = useState<Plans | null>(null);
  const [failed, setFailed] = useState(false);
  const [now] = useState(() => new Date());
  const latest = useRef<Plans | null>(null);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    apiFetch<Plans>("/life/plans", { token })
      .then((d) => {
        if (!alive) return;
        latest.current = { years: d.years };
        setDoc(latest.current);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [token]);

  if (!doc) return null;
  const pick = (): { year: Year; month: number; next: boolean } | null => {
    const thisYear = doc.years.find((y) => y.year === now.getFullYear() && y.roadmap);
    if (thisYear) return { year: thisYear, month: now.getMonth(), next: false };
    const nextYear = now.getMonth() === 11 ? doc.years.find((y) => y.year === now.getFullYear() + 1 && y.roadmap) : undefined;
    return nextYear ? { year: nextYear, month: 0, next: true } : null;
  };
  const target = pick();
  if (!target?.year.roadmap) return null;
  const { year, month } = target;
  const road = year.roadmap!;
  const steps = road.months[month].steps;
  const c = stepsCount(steps);
  const areas = new Map(road.areas.map((a) => [a.key, a]));
  const overdue = road.months.reduce((n, m, mi) => n + (isPast(year.year, mi, now) ? m.steps.filter((s) => !s.done).length : 0), 0);

  const toggle = (id: string) => {
    const prev = latest.current!;
    const next: Plans = {
      years: prev.years.map((y) =>
        y.id === year.id && y.roadmap
          ? { ...y, roadmap: { ...y.roadmap, months: y.roadmap.months.map((m, i) => (i === month ? { ...m, steps: m.steps.map((s) => (s.id === id ? { ...s, done: !s.done } : s)) } : m)) } }
          : y,
      ),
    };
    latest.current = next;
    setDoc(next);
    apiFetch("/life/plans", { token: token ?? undefined, method: "PUT", body: JSON.stringify(next) })
      .then(() => setFailed(false))
      .catch(() => {
        if (latest.current === next) {
          latest.current = prev;
          setDoc(prev);
        }
        setFailed(true);
      });
  };
  // The Plans page opens on the year and view it last showed: point it at this roadmap.
  const openRoadmap = () => {
    window.localStorage.setItem("olivia.plans.year", year.id);
    window.localStorage.setItem("olivia.plans.view", "roadmap");
  };

  return (
    <section className="rounded-2xl border border-black/5 bg-white/90 p-4 shadow-[0_8px_30px_rgba(18,16,13,0.05)] sm:p-5" aria-label={t(target.next ? "Next month" : "This month")}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#8f8676]">{t(target.next ? "Next month" : "This month")}</p>
        <h2 className="text-lg font-semibold text-[#1f1c17]">
          {monthName(month, locale)} {year.year}
          {road.months[month].title ? <span className="font-normal text-[#6f675b]"> · {road.months[month].title}</span> : null}
        </h2>
        <span className="ml-auto text-sm font-semibold tabular-nums text-[#1f1c17]">
          {c.done}/{c.total}
        </span>
      </div>
      <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-black/5">
        <span className="block h-full rounded-full bg-emerald-600 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${c.total ? (c.done / c.total) * 100 : 0}%` }} />
      </span>
      {steps.length ? (
        <ul className="mt-3 grid gap-x-6 gap-y-0.5 sm:grid-cols-2">
          {steps.map((s) => (
            <li key={s.id}>
              <button type="button" aria-pressed={s.done} onClick={() => toggle(s.id)} className="flex w-full items-start gap-2.5 rounded-lg px-1 py-1.5 text-left text-sm hover:bg-[#faf8f2]">
                <span
                  className={`mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 text-[10px] font-bold leading-none ${s.done ? "border-emerald-600 bg-emerald-600 text-white" : "border-black/20 text-transparent"}`}
                  aria-hidden
                >
                  ✓
                </span>
                <i className="mt-[6px] h-2 w-2 shrink-0 rounded-full" style={{ background: safeColor(areas.get(s.area)?.color ?? "") }} title={areas.get(s.area)?.name} />
                <span className={`min-w-0 ${s.done ? "text-[#8f8676] line-through decoration-black/30" : "text-[#1f1c17]"}`}>{s.text}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-[#8f8676]">{t("Nothing planned for this month.")}</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-black/5 pt-3 text-xs">
        {overdue ? <span className="rounded-full bg-rose-50 px-2.5 py-1 font-medium text-rose-800">{t("{n} left from earlier months", { n: overdue })}</span> : null}
        {failed ? <span className="text-rose-700">{t("Could not save — the change was undone.")}</span> : null}
        <Link href="/life/plans" onClick={openRoadmap} className="ml-auto font-medium text-[#3b352d] hover:text-[#1f1c17]">
          {t("Open the roadmap")} →
        </Link>
      </div>
    </section>
  );
}
