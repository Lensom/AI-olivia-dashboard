"use client";

/*
 * Stats: the numbers about the past, by year or for all time. A year shows its "year in books" (the summary, its best,
 * the discovery and the letdown); All time shows the latest reads and the charts that used to fill the Overview.
 * It opens on the latest year, and the choice lives in the address (?year=2025 or ?year=all), so it survives a reload.
 */

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LibraryAnalytics, useLibraryYears, YearInBooks } from "@/features/library/year-in-books";
import { useT } from "@/lib/i18n";
import { useLibrary } from "@/state/library-store";
import { YearStatsSkeleton } from "@/components/skeletons/media";

const chip = (active: boolean) =>
  `rounded-full px-3 py-1 text-xs font-medium tabular-nums ${active ? "bg-ink text-paper" : "border border-black/10 bg-white text-ink-2 hover:bg-surface"}`;

function Stats() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { items, isLoaded, loadError } = useLibrary();
  const years = useLibraryYears();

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
          </button>
        ))}
        <button type="button" onClick={() => pick("all")} aria-pressed={year == null} className={chip(year == null)}>
          {t("All time")}
        </button>
      </div>

      {year != null ? <YearInBooks year={year} /> : <LibraryAnalytics items={items} />}
    </div>
  );
}

export default function LibraryStatsPage() {
  // useSearchParams needs a Suspense boundary, or the build can't prerender the page.
  return (
    <Suspense>
      <Stats />
    </Suspense>
  );
}
