"use client";

/*
 * Library Overview: what to read now. It leads with what you're reading and a pick from Want to read, then the best
 * of the list and the next book of each series you've started, then your recommendations. Everything about the past
 * (charts, the year in books) is on Stats, achievements and series have their own tabs, and the tabs carry each
 * type's count, so this page stays short. Same shape as the Cinematography Overview.
 */

import Link from "next/link";
import { useMemo, useState } from "react";
import { Poster } from "@/features/cinema/ui";
import { CollapsibleCard } from "@/features/investing/dashboard/widgets";
import { investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { LibraryAiPicks } from "@/features/library/ai-picks";
import { downloadLibraryCsv } from "@/features/library/export";
import { libraryKindMeta } from "@/features/library/nav";
import { NextInSeriesCard } from "@/features/library/series";
import type { LibraryItem } from "@/features/library/types";
import { CoverRow, ReadersRating } from "@/features/library/ui";
import { WhatToRead } from "@/features/library/what-to-read";
import { useLocale, useT } from "@/lib/i18n";
import { useLibrary } from "@/state/library-store";
import { MediaOverviewSkeleton } from "@/components/skeletons/media";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";

function avgScore(list: LibraryItem[]): number | null {
  const s = list.filter((t) => t.score != null);
  return s.length ? s.reduce((a, t) => a + (t.score ?? 0), 0) / s.length : null;
}

export default function LibraryOverview() {
  const { items, isLoaded, loadError } = useLibrary();
  const tr = useT();
  const locale = useLocale();
  const [thisYear] = useState(() => new Date().getFullYear());

  const s = useMemo(() => {
    const read = items.filter((t) => t.status === "read");
    const thisYearRead = read.filter((t) => t.finish_date.startsWith(`${thisYear}-`));
    return {
      read,
      avg: avgScore(items),
      planned: items.filter((t) => t.status === "planned").length,
      reading: items.filter((t) => t.status === "reading"),
      recommended: [...items.filter((t) => t.recommended)].sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || b.finish_date.localeCompare(a.finish_date)),
      thisYear: thisYearRead.length,
      lastYear: read.filter((t) => t.finish_date.startsWith(`${thisYear - 1}-`)).length,
      pagesThisYear: thisYearRead.reduce((a, t) => a + (t.pages ?? 0), 0),
      pagesTotal: read.reduce((a, t) => a + (t.pages ?? 0), 0),
      // Want to read, the best-rated by other readers first.
      next: items
        .filter((x) => x.status === "planned")
        .sort((p, q) => (q.source_rating ?? 0) - (p.source_rating ?? 0) || Number(q.recommended) - Number(p.recommended))
        .slice(0, 6),
    };
  }, [items, thisYear]);

  if (loadError) return <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800">{tr(loadError)}</p>;
  if (!isLoaded) return <MediaOverviewSkeleton lists={2} />;

  const pages = (key: string, n: number) => tr(key, { n }).replace(String(n), n.toLocaleString(locale));
  const stats = [
    {
      label: tr("Titles"),
      value: String(items.length),
      sub: tr("{read} read · {reading} reading · {planned} want to read", { read: s.read.length, reading: s.reading.length, planned: s.planned }),
    },
    {
      label: tr("Read in {year}", { year: thisYear }),
      value: String(s.thisYear),
      sub: tr("{n} in {year}", { n: s.lastYear, year: thisYear - 1 }) + (s.pagesThisYear ? ` · ${pages("{n} pages", s.pagesThisYear)}` : ""),
    },
    { label: tr("Average score"), value: s.avg != null ? `★ ${s.avg.toFixed(1)}` : "—", sub: tr("your grades, out of 5") },
    {
      label: tr("Recommended"),
      value: String(s.recommended.length),
      sub: s.pagesTotal ? pages("{n} pages read in total", s.pagesTotal) : tr("ticked as worth reading"),
    },
  ];

  return (
    <div className="space-y-5">
      {/* One strip of figures instead of a row of cards: they orient, they aren't the page. */}
      <section className="grid grid-cols-2 gap-y-4 rounded-2xl border border-black/5 bg-white/90 px-4 py-4 shadow-card sm:px-5 lg:grid-cols-4 lg:divide-x lg:divide-black/5" aria-label={tr("Totals")}>
        {stats.map((x) => (
          <div key={x.label} className="min-w-0 px-1 lg:px-5 lg:first:pl-0">
            <p className="text-xs text-subtle">{x.label}</p>
            <p className="mt-0.5 text-2xl font-semibold tabular-nums text-ink">{x.value}</p>
            <p className="truncate text-xs text-muted" title={x.sub}>{x.sub}</p>
          </div>
        ))}
      </section>

      {s.reading.length ? (
        <section className={card} aria-labelledby="library-reading-title">
          <h2 id="library-reading-title" className="mb-3 text-base font-semibold text-ink">{tr("Reading now")}</h2>
          <CoverRow list={s.reading} empty="" />
        </section>
      ) : null}

      <WhatToRead />

      {/* What to read after that: the best of Want to read, and the next book of each series you've started. */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        {s.next.length ? (
          <section className={card} aria-labelledby="library-next-title">
            <h2 id="library-next-title" className="text-sm font-semibold text-ink">{tr("Up next")}</h2>
            <p className="mb-2 text-xs text-muted">{tr("From Want to read, highest readers' rating first")}</p>
            <ul>
              {s.next.map((x) => (
                <li key={x.id}>
                  <Link href={`/library/${libraryKindMeta(x.kind).slug}`} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5 hover:bg-surface">
                    <Poster src={x.cover} title={x.title} className="h-10 w-7 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-ink">{x.title}</span>
                      <span className="block truncate text-[11px] text-subtle">
                        {[x.authors[0], x.pages ? tr("{n} pages", { n: x.pages }) : ""].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="shrink-0">{x.source_rating != null ? <ReadersRating rating={x.source_rating} votes={null} /> : null}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <NextInSeriesCard />
      </div>

      <CollapsibleCard id="library-recommended" title="Your recommendations" hint="highest score first">
        <div className="mt-3">
          <CoverRow list={s.recommended.slice(0, 20)} empty="Press the thumbs-up on a book to recommend it." />
        </div>
      </CollapsibleCard>

      <LibraryAiPicks />

      {items.length ? (
        <div className="flex justify-end">
          <button type="button" onClick={() => downloadLibraryCsv(items, `library-${new Date().toISOString().slice(0, 10)}.csv`)} className={investingToolbarBtn}>
            {tr("Export all to CSV")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
