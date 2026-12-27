"use client";

import { UpcomingRow, useUpcoming, type Upcoming } from "@/features/cinema/upcoming";
import { useLocale, useT } from "@/lib/i18n";
import { UpcomingSkeleton } from "@/components/skeletons/media";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";

/**
 * Groups by how soon, because what matters is what comes out next: the coming week, the rest of the month,
 * then one group per calendar month. `label` is an interface key or a "YYYY-MM" month.
 */
function bySoon(list: Upcoming[], today: string): { key: string; label: string; month: boolean; list: Upcoming[] }[] {
  const days = (d: string) => Math.round((Date.parse(d) - Date.parse(today)) / 86_400_000);
  const groups = new Map<string, { key: string; label: string; month: boolean; list: Upcoming[] }>();
  for (const u of list) {
    const n = days(u.date);
    const g = n <= 7 ? { key: "week", label: "This week", month: false } : n <= 31 ? { key: "month", label: "This month", month: false } : { key: u.date.slice(0, 7), label: u.date.slice(0, 7), month: true };
    if (!groups.has(g.key)) groups.set(g.key, { ...g, list: [] });
    groups.get(g.key)!.list.push(u);
  }
  return [...groups.values()];
}

export default function CinemaUpcomingPage() {
  const t = useT();
  const locale = useLocale();
  const { soon, justOut, today, isLoading } = useUpcoming();
  const month = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" });

  if (isLoading) return <UpcomingSkeleton />;

  return (
    <div className="space-y-5">
      <p className="max-w-3xl text-sm text-muted">
        {t("New seasons and episodes of series you watch, premieres on your watchlist, and new films of franchises you've started. Dates come from TMDB, are refreshed daily and can move.")}
      </p>

      {!soon.length ? (
        <p className={`${card} text-center text-sm text-subtle`}>{t("Nothing announced yet for what you watch.")}</p>
      ) : (
        bySoon(soon, today).map((g) => (
          <section key={g.key} className={g.key === "week" ? `${card} ring-1 ring-accent/20` : card}>
            <h2 className={`font-semibold text-ink ${g.key === "week" ? "text-base" : "text-sm"} ${g.month ? "capitalize" : ""}`}>{g.month ? month(g.label) : t(g.label)}</h2>
            <ul className="mt-1 divide-y divide-black/5">
              {g.list.map((u) => (
                <UpcomingRow key={u.key} u={u} today={today} />
              ))}
            </ul>
          </section>
        ))
      )}

      {justOut.length ? (
        <section className={card}>
          <h2 className="text-sm font-semibold text-ink">{t("Out lately in your franchises")}</h2>
          <p className="text-xs text-muted">{t("Released in the last two months, not watched yet.")}</p>
          <ul className="mt-1 divide-y divide-black/5">
            {justOut.map((u) => (
              <UpcomingRow key={u.key} u={u} today={today} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
