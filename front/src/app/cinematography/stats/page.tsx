"use client";

/*
 * Stats: the numbers about the past, by year or for all time. A year shows its "year in film" (the summary, its best,
 * the discovery and the letdown); All time shows the charts. It opens on the latest year, the most telling view, and
 * the choice lives in the address (?year=2025 or ?year=all), so it survives a reload and can be bookmarked.
 * It replaced two tabs, Year in film and Stats; /cinematography/year redirects here (next.config.ts).
 */

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { inlineIcon, PinIcon } from "@/components/layout/icons";
import { CinemaAnalytics } from "@/features/cinema/overview-analytics";
import { HiddenYears, useCinemaYears, YearInFilm } from "@/features/cinema/year-in-film";
import { useT } from "@/lib/i18n";
import { useCinema } from "@/state/cinema-store";
import { YearStatsSkeleton } from "@/components/skeletons/media";

const chip = (active: boolean) =>
  `rounded-full px-3 py-1 text-xs font-medium tabular-nums ${active ? "bg-ink text-paper" : "border border-black/10 bg-white text-ink-2 hover:bg-surface"}`;

function Stats() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { items, isLoaded, loadError } = useCinema();
  const { years, fixed } = useCinemaYears();

  if (loadError) return <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800">{t(loadError)}</p>;
  if (!isLoaded) return <YearStatsSkeleton />;

  const asked = params.get("year");
  const year = asked === "all" ? null : years.includes(Number(asked)) ? Number(asked) : (years[0] ?? null);
  const pick = (v: number | "all") => router.replace(`${pathname}?year=${v}`, { scroll: false });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Year")}>
        {years.map((y) => (
          <button key={y} type="button" onClick={() => pick(y)} aria-pressed={y === year} className={chip(y === year)}>
            {y}
            {fixed[String(y)] ? (
              <span title={t("fixed")}>
                <PinIcon className={`${inlineIcon} ml-1`} />
                <span className="sr-only">{t("fixed")}</span>
              </span>
            ) : null}
          </button>
        ))}
        <button type="button" onClick={() => pick("all")} aria-pressed={year == null} className={chip(year == null)}>
          {t("All time")}
        </button>
      </div>

      {year != null ? <YearInFilm year={year} /> : <CinemaAnalytics items={items} />}

      <HiddenYears />
    </div>
  );
}

export default function CinemaStatsPage() {
  // useSearchParams needs a Suspense boundary, or the build can't prerender the page.
  return (
    <Suspense>
      <Stats />
    </Suspense>
  );
}
