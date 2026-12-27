"use client";

/*
 * Cinematography Overview: what to watch now. It leads with the series you're in the middle of and tonight's pick,
 * then what's new or coming, then your recommendations. Everything about the past (charts, achievements,
 * franchises, the year) has its own tab, and the tabs carry each type's count, so this page stays short.
 */

import Link from "next/link";
import { useMemo, useState } from "react";
import { cinemaKindMeta } from "@/features/cinema/nav";
import { isSeries, newSeasons, watchedMinutes, type CinemaTitle } from "@/features/cinema/types";
import { MiniRow, Poster, ScoreBadge } from "@/features/cinema/ui";
import { CinemaAiPicks } from "@/features/cinema/ai-picks";
import { downloadCsv } from "@/features/cinema/export";
import { TonightPicker } from "@/features/cinema/tonight";
import { UpcomingCard } from "@/features/cinema/upcoming";
import { investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { useLocale, useT } from "@/lib/i18n";
import { useCinema } from "@/state/cinema-store";
import { CollapsibleCard } from "@/features/investing/dashboard/widgets";
import { MediaOverviewSkeleton } from "@/components/skeletons/media";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";

function avgScore(list: CinemaTitle[]): number | null {
  const s = list.filter((t) => t.score != null);
  return s.length ? s.reduce((a, t) => a + (t.score ?? 0), 0) / s.length : null;
}

/** A shelf of posters, big enough to recognise. `meta` is the line under each title (type and year by default). */
function PosterRow({ list, empty, meta }: { list: CinemaTitle[]; empty: string; meta?: (t: CinemaTitle) => React.ReactNode }) {
  const tr = useT();
  if (!list.length) return <p className="text-xs text-subtle">{tr(empty)}</p>;
  return (
    <ul className="flex gap-4 overflow-x-auto pb-1">
      {list.map((t) => (
        <li key={t.id} className="w-28 shrink-0 sm:w-32">
          <Link href={`/cinematography/${cinemaKindMeta(t.kind).slug}`} className="group block">
            <span className="relative block">
              <Poster src={t.poster} title={t.title} className="aspect-[2/3] w-28 text-lg transition-transform group-hover:-translate-y-0.5 sm:w-32" />
              <span className="absolute left-1.5 top-1.5"><ScoreBadge score={t.score} /></span>
            </span>
            <span className="mt-1.5 block truncate text-sm font-medium text-ink">{t.title}</span>
            <span className="block truncate text-xs text-subtle">
              {meta ? meta(t) : [tr(cinemaKindMeta(t.kind).label), t.year].filter(Boolean).join(" · ")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function CinematographyOverview() {
  const { items, isLoaded, loadError } = useCinema();
  const tr = useT();
  const locale = useLocale();
  const [thisYear] = useState(() => new Date().getFullYear());

  const s = useMemo(() => {
    const watched = items.filter((t) => t.status === "watched");
    // You vs IMDb on the titles that have both.
    const both = items.filter((t) => t.score != null && t.imdb_rating != null);
    const vsImdb = both.length
      ? { n: both.length, mine: both.reduce((a, t) => a + (t.score ?? 0), 0) / both.length, imdb: both.reduce((a, t) => a + (t.imdb_rating ?? 0), 0) / both.length }
      : null;
    const minutes = items.filter((t) => t.view_year === thisYear).reduce((a, t) => a + watchedMinutes(t), 0);
    return {
      watched,
      avg: avgScore(items),
      recommended: [...items.filter((t) => t.recommended)].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)),
      watching: items.filter((t) => t.status === "watching"),
      planned: items.filter((t) => t.status === "planned").length,
      thisYear: items.filter((t) => t.view_year === thisYear && t.status !== "planned").length,
      hours: Math.round(minutes / 60),
      vsImdb,
      // Series with seasons out that you haven't watched, most behind first.
      behind: items.filter((x) => isSeries(x.kind) && x.status !== "dropped" && newSeasons(x) > 0).sort((p, q) => newSeasons(q) - newSeasons(p)).slice(0, 6),
      // The watchlist, best-rated first.
      next: items
        .filter((x) => x.status === "planned")
        .sort((p, q) => (q.imdb_rating ?? 0) - (p.imdb_rating ?? 0) || Number(q.recommended) - Number(p.recommended))
        .slice(0, 6),
    };
  }, [items, thisYear]);

  if (loadError) return <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800">{tr(loadError)}</p>;
  if (!isLoaded) return <MediaOverviewSkeleton lists={3} />;

  const stats = [
    { label: tr("Titles"), value: String(items.length), sub: tr("{watched} watched · {planned} planned", { watched: s.watched.length, planned: s.planned }) },
    { label: tr("Watched in {year}", { year: thisYear }), value: String(s.thisYear), sub: s.hours ? tr("~{n} h of watching this year", { n: s.hours.toLocaleString(locale) }) : tr("by year watched") },
    {
      label: tr("Average score"),
      value: s.avg != null ? s.avg.toFixed(1) : "—",
      sub: s.vsImdb ? tr("IMDb {v} on the same {n} titles", { v: s.vsImdb.imdb.toFixed(1), n: s.vsImdb.n }) : tr("your grades, out of 10"),
    },
    { label: tr("Recommended"), value: String(s.recommended.length), sub: tr("ticked as worth watching") },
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

      {s.watching.length ? (
        <section className={card} aria-labelledby="cinema-watching-title">
          <h2 id="cinema-watching-title" className="mb-3 text-base font-semibold text-ink">{tr("Watching now")}</h2>
          <PosterRow
            list={s.watching}
            empty=""
            meta={(t) =>
              t.seasons != null && t.watched_seasons != null ? (
                <>
                  {t.watched_seasons} / {t.seasons}
                  {newSeasons(t) ? <span className="ml-1.5 rounded bg-sky-50 px-1 text-[11px] font-medium text-sky-800">{tr("+{n} new", { n: newSeasons(t) })}</span> : null}
                </>
              ) : (
                tr(cinemaKindMeta(t.kind).label)
              )
            }
          />
        </section>
      ) : null}

      <TonightPicker />

      {/* What's new or about to be: announced dates, seasons you're behind on, the best of the watchlist. */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 [&>*]:min-w-0">
        <UpcomingCard />
        {s.behind.length ? (
          <section className={card} aria-labelledby="cinema-behind-title">
            <h2 id="cinema-behind-title" className="text-sm font-semibold text-ink">{tr("New seasons out")}</h2>
            <p className="mb-2 text-xs text-muted">{tr("Series with seasons you haven't watched yet")}</p>
            <ul>
              {s.behind.map((x) => (
                <MiniRow
                  key={x.id}
                  t={x}
                  right={
                    <span className="text-ink-2">
                      {x.watched_seasons} / {x.seasons} <span className="ml-1 rounded bg-sky-50 px-1 text-[11px] font-medium text-sky-800">{tr("+{n} new", { n: newSeasons(x) })}</span>
                    </span>
                  }
                />
              ))}
            </ul>
          </section>
        ) : null}
        {s.next.length ? (
          <section className={card} aria-labelledby="cinema-next-title">
            <h2 id="cinema-next-title" className="text-sm font-semibold text-ink">{tr("Watch next")}</h2>
            <p className="mb-2 text-xs text-muted">{tr("From your watchlist, highest IMDb rating first")}</p>
            <ul>
              {s.next.map((x) => (
                <MiniRow key={x.id} t={x} right={x.imdb_rating != null ? <span className="text-ink-2">IMDb {x.imdb_rating.toFixed(1)}</span> : null} />
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <CollapsibleCard id="cinema-recommended" title="Your recommendations" hint="highest score first">
        <div className="mt-3">
          <PosterRow list={s.recommended.slice(0, 20)} empty="Press the thumbs-up on a title to recommend it." />
        </div>
      </CollapsibleCard>

      <CinemaAiPicks />

      {items.length ? (
        <div className="flex justify-end">
          <button type="button" onClick={() => downloadCsv(items, `cinematography-${new Date().toISOString().slice(0, 10)}.csv`)} className={investingToolbarBtn}>
            {tr("Export all to CSV")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
