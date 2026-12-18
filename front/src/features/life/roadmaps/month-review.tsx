"use client";

/*
 * The month review: once a month is over (from its last day), what it left undone, to carry into the next month on
 * purpose instead of letting it pile up under "left from earlier months". Carried items get days in the next month's
 * first two weeks (schedule.ts carryDays); the move can be taken back from the "Undo" toast, and any single item can
 * still be moved by hand in the calendar.
 */

import { AREAS } from "@/features/life/roadmaps/areas";
import { carryDays, type Planned } from "@/features/life/roadmaps/schedule";
import { useLocale, useT } from "@/lib/i18n";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";

export function MonthReview({
  monthName,
  nextName,
  nextStart,
  open,
  total,
  load,
  onMove,
}: {
  monthName: string;
  /** The next month's name and first day; null when the roadmaps end with this month. */
  nextName: string | null;
  nextStart: string | null;
  /** The month's items not done yet, in day order. */
  open: Planned[];
  total: number;
  /** How many items a day already has, for spreading what's carried. */
  load: (day: string) => number;
  onMove: (moves: { slug: string; id: string; day: string }[], undoText: string) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const must = open.filter((p) => p.item.must).length;
  const date = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale === "uk" ? "uk-UA" : "en-US", { day: "numeric", month: "short", timeZone: "UTC" });

  const carry = (items: Planned[]) => {
    if (!nextStart || !nextName) return;
    const days = carryDays(items.length, nextStart, load);
    onMove(
      items.map((p, i) => ({ slug: p.def.slug, id: p.item.id, day: days[i] })),
      t("Moved {n} to {month}", { n: items.length, month: nextName }),
    );
  };

  return (
    <section className={`${card} space-y-3`} aria-label={t("Month review")}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-base font-semibold text-ink">{t("{month} review", { month: monthName })}</h2>
        <p className="text-sm text-muted">
          {open.length
            ? t("Done {d} of {n}; {left} left, {must} of them must-have.", { d: total - open.length, n: total, left: open.length, must })
            : t("Everything planned for the month is done.")}
        </p>
        {open.length && nextName ? (
          <button
            type="button"
            onClick={() => carry(open)}
            className="ml-auto rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-sm font-medium text-ink-2 hover:bg-surface"
          >
            {t("Move all {n} to {month}", { n: open.length, month: nextName })}
          </button>
        ) : null}
      </div>
      {open.length ? (
        <ul className="space-y-1">
          {open.map((p) => {
            const area = AREAS[p.area];
            return (
              <li key={`${p.def.slug}-${p.item.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-surface/60 px-2.5 py-1.5">
                {area ? <span className={`rounded px-1.5 py-px text-[10.5px] font-semibold ${area.tag}`}>{area.label}</span> : null}
                <span className="min-w-0 flex-1 text-sm text-ink">
                  {p.item.name}
                  {p.item.must ? null : <span className="ml-1.5 text-[11px] text-subtle">{t("bonus")}</span>}
                </span>
                <span className="text-xs tabular-nums text-subtle">{date(p.day)}</span>
                {nextName ? (
                  <button type="button" onClick={() => carry([p])} className="text-xs font-medium text-accent hover:underline">
                    {t("To {month}", { month: nextName })}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {open.length && !nextName ? <p className="text-xs text-subtle">{t("This is the roadmaps' last month: there's no next one to move them to.")}</p> : null}
    </section>
  );
}
