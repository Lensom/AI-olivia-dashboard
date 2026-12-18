"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Poster } from "@/features/cinema/ui";
import { CollapsibleCard } from "@/features/investing/dashboard/widgets";
import { LIBRARY_KINDS, libraryKindMeta } from "@/features/library/nav";
import type { LibraryItem } from "@/features/library/types";
import { CoverRow, Stars } from "@/features/library/ui";
import { HBars, VBars } from "@/features/shared/bar-charts";
import { useLocale, useT } from "@/lib/i18n";
import { useLibrary } from "@/state/library-store";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";
const label = "text-[11px] font-semibold text-subtle";

/** A book belongs to the year you finished it; one without a finish date to no year. */
const readIn = (items: LibraryItem[], year: number) => items.filter((t) => t.status === "read" && t.finish_date.startsWith(`${year}-`));

const byScore = (a: LibraryItem, b: LibraryItem) =>
  (b.score ?? -1) - (a.score ?? -1) || Number(b.recommended) - Number(a.recommended) || (b.source_rating ?? -1) - (a.source_rating ?? -1) || a.title.localeCompare(b.title);

function countBy(list: LibraryItem[], keys: (t: LibraryItem) => string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of list) for (const k of new Set(keys(t))) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}

type Group = { name: string; n: number; avg: number | null };

/** The most-read names in a list (genres, authors), with your average score; ties go to the better-liked. */
function favourite(list: LibraryItem[], pick: (t: LibraryItem) => string[], min: number): Group | null {
  const groups = new Map<string, LibraryItem[]>();
  for (const t of list) for (const name of new Set(pick(t))) groups.set(name, [...(groups.get(name) ?? []), t]);
  const ranked = [...groups]
    .filter(([, g]) => g.length >= min)
    .map(([name, g]): Group => {
      const scored = g.filter((t) => t.score != null);
      return { name, n: g.length, avg: scored.length ? scored.reduce((s, t) => s + (t.score ?? 0), 0) / scored.length : null };
    })
    .sort((a, b) => b.n - a.n || (b.avg ?? 0) - (a.avg ?? 0));
  return ranked[0] ?? null;
}

function summarize(items: LibraryItem[], year: number) {
  const list = readIn(items, year);
  const scored = list.filter((t) => t.score != null);
  const vsReaders = list.filter((t) => t.score != null && t.source_rating != null);
  const diff = (t: LibraryItem) => (t.score ?? 0) - (t.source_rating ?? 0);
  // Liked far more than other readers: your discovery of the year. Liked far less: the letdown.
  const discovery = [...vsReaders].filter((t) => (t.score ?? 0) >= 4 && diff(t) > 0).sort((a, b) => diff(b) - diff(a))[0] ?? null;
  const letdown = [...vsReaders].filter((t) => diff(t) <= -1).sort((a, b) => diff(a) - diff(b))[0] ?? null;
  return {
    count: list.length,
    byKind: LIBRARY_KINDS.map((k) => ({ kind: k, n: list.filter((t) => t.kind === k.kind).length })).filter((x) => x.n),
    pages: list.reduce((s, t) => s + (t.pages ?? 0), 0),
    unknownPages: list.some((t) => t.pages == null),
    avg: scored.length ? scored.reduce((s, t) => s + (t.score ?? 0), 0) / scored.length : null,
    recommended: list.filter((t) => t.recommended).length,
    top: [...scored].sort(byScore).slice(0, 5),
    discovery,
    letdown,
    genre: favourite(list, (t) => t.genres, 2),
    author: favourite(list, (t) => t.authors, 2),
    wall: [...list].sort(byScore),
  };
}

/** The years you finished something in, newest first. */
export function useLibraryYears(): number[] {
  const { items } = useLibrary();
  return useMemo(
    () =>
      [...new Set(items.filter((t) => t.status === "read").map((t) => Number(t.finish_date.slice(0, 4))).filter((y) => y > 1900))].sort((a, b) => b - a),
    [items],
  );
}

function Pick({ t, caption, note }: { t: LibraryItem; caption: string; note: string }) {
  return (
    <Link href={`/library/${libraryKindMeta(t.kind).slug}`} className={`${card} flex gap-3 transition hover:bg-white`}>
      <Poster src={t.cover} title={t.title} className="aspect-[2/3] w-16 shrink-0 text-sm" />
      <div className="min-w-0">
        <p className={label}>{caption}</p>
        <p className="mt-1 font-semibold text-ink">{t.title}</p>
        <p className="mt-0.5 text-xs text-muted">{note}</p>
      </div>
    </Link>
  );
}

/** One year in books: the summary, its best, its surprises and every cover. The Stats tab picks the year. */
export function YearInBooks({ year }: { year: number }) {
  const t = useT();
  const locale = useLocale();
  const { items } = useLibrary();
  const s = useMemo(() => summarize(items, year), [items, year]);
  const before = useMemo(() => readIn(items, year - 1).length, [items, year]);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-ink p-5 text-paper sm:p-7">
        <p className="text-xs font-medium text-paper/60">{t("Your {year} in books", { year })}</p>
        <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <p className="text-3xl font-semibold tabular-nums sm:text-4xl">{s.count}</p>
            <p className="text-xs text-paper/60">
              {t("titles read")}
              {before ? ` · ${s.count >= before ? "+" : ""}${s.count - before} ${t("vs {year}", { year: year - 1 })}` : ""}
            </p>
          </div>
          <div>
            <p className="text-3xl font-semibold tabular-nums sm:text-4xl">{s.pages ? `${s.unknownPages ? "~" : ""}${s.pages.toLocaleString(locale)}` : "—"}</p>
            <p className="text-xs text-paper/60">{t("pages")}{s.unknownPages && s.pages ? ` · ${t("some titles have no page count")}` : ""}</p>
          </div>
          <div>
            <p className="text-3xl font-semibold tabular-nums sm:text-4xl">{s.avg != null ? `★ ${s.avg.toFixed(1)}` : "—"}</p>
            <p className="text-xs text-paper/60">{t("your average score")}</p>
          </div>
          <div>
            <p className="text-3xl font-semibold tabular-nums sm:text-4xl">{s.recommended}</p>
            <p className="text-xs text-paper/60">{t("recommended")}</p>
          </div>
        </div>
        <p className="mt-4 text-xs text-paper/60">{s.byKind.map((x) => t(x.kind.count, { n: x.n })).join(" · ")}</p>
      </section>

      {s.top.length ? (
        <section className={card}>
          <h2 className="text-sm font-semibold text-ink">{t("Best of {year}", { year })}</h2>
          <ol className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
            {s.top.map((x, i) => (
              <li key={x.id} className="min-w-0">
                <Link href={`/library/${libraryKindMeta(x.kind).slug}`} className="group block">
                  <span className="relative block">
                    <Poster src={x.cover} title={x.title} className="aspect-[2/3] w-full text-lg transition group-hover:-translate-y-0.5" />
                    <span className="absolute left-1.5 top-1.5 rounded-full bg-ink px-1.5 text-[11px] font-semibold text-on-strong">#{i + 1}</span>
                  </span>
                  <span className="mt-1 block truncate text-xs font-medium text-ink">{x.title}</span>
                  <Stars score={x.score} />
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2">
        {s.discovery ? (
          <Pick
            t={s.discovery}
            caption={t("Discovery of the year")}
            note={t("You gave it ★ {mine}, readers ★ {readers}: you liked it more than most.", { mine: s.discovery.score ?? "", readers: s.discovery.source_rating?.toFixed(1) ?? "" })}
          />
        ) : null}
        {s.letdown ? (
          <Pick
            t={s.letdown}
            caption={t("Letdown of the year")}
            note={t("You gave it ★ {mine}, readers ★ {readers}.", { mine: s.letdown.score ?? "", readers: s.letdown.source_rating?.toFixed(1) ?? "" })}
          />
        ) : null}
        {s.genre ? (
          <div className={card}>
            <p className={label}>{t("Genre of the year")}</p>
            <p className="mt-1 font-semibold text-ink">{s.genre.name}</p>
            <p className="mt-0.5 text-xs text-muted">
              {t("{n} titles", { n: s.genre.n })}
              {s.genre.avg != null ? ` · ${t("avg {v}", { v: `★ ${s.genre.avg.toFixed(1)}` })}` : ""}
            </p>
          </div>
        ) : null}
        {s.author ? (
          <div className={card}>
            <p className={label}>{t("Author of the year")}</p>
            <p className="mt-1 font-semibold text-ink">{s.author.name}</p>
            <p className="mt-0.5 text-xs text-muted">
              {t("{n} titles", { n: s.author.n })}
              {s.author.avg != null ? ` · ${t("avg {v}", { v: `★ ${s.author.avg.toFixed(1)}` })}` : ""}
            </p>
          </div>
        ) : null}
      </section>

      {s.wall.length ? (
        <section className={card}>
          <h2 className="text-sm font-semibold text-ink">{t("Everything you read in {year}", { year })}</h2>
          <ul className="mt-3 grid grid-cols-5 gap-1.5 sm:grid-cols-8 lg:grid-cols-12">
            {s.wall.map((x) => (
              <li key={x.id} title={`${x.title}${x.score != null ? ` · ★ ${x.score}` : ""}`}>
                <Poster src={x.cover} title={x.title} className="aspect-[2/3] w-full text-[10px]" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/** All time: the latest reads and the charts that used to sit on the Overview. */
export function LibraryAnalytics({ items }: { items: LibraryItem[] }) {
  const tr = useT();
  const s = useMemo(() => {
    const read = items.filter((t) => t.status === "read");
    const finishedYears = read.map((t) => Number(t.finish_date.slice(0, 4))).filter((y) => y > 1900);
    const perYear = countBy(read, (t) => (t.finish_date ? [t.finish_date.slice(0, 4)] : []));
    const yearRows: [string, number][] = [];
    if (finishedYears.length) {
      for (let y = Math.min(...finishedYears); y <= Math.max(...finishedYears); y++) yearRows.push([String(y), perYear.get(String(y)) ?? 0]);
    }
    const scoreCounts = countBy(items, (t) => (t.score != null ? [String(Math.round(t.score))] : []));
    return {
      read,
      recent: [...read].filter((t) => t.finish_date).sort((a, b) => b.finish_date.localeCompare(a.finish_date)).slice(0, 12),
      yearRows,
      scoreRows: [1, 2, 3, 4, 5].map((n) => [`${n}★`, scoreCounts.get(String(n)) ?? 0] as [string, number]),
      scored: [...scoreCounts.values()].reduce((a, n) => a + n, 0),
      genreRows: [...countBy(items, (t) => t.genres).entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
      authorRows: [...countBy(read, (t) => t.authors).entries()].filter((r) => r[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 8),
    };
  }, [items]);

  return (
    <div className="space-y-5">
      <CollapsibleCard id="library-recent" title="Recently finished">
        <div className="mt-3">
          <CoverRow list={s.recent} empty="Add a finish date to see your latest reads." />
        </div>
      </CollapsibleCard>

      <section className="grid grid-cols-1 gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <CollapsibleCard id="library-per-year" title="Finished per year" hint="Titles read, by the year you finished them">
          <div className="mt-5">
            <VBars rows={s.yearRows} unit="{n} titles" empty="Add finish dates to see this." />
          </div>
        </CollapsibleCard>
        <CollapsibleCard id="library-scores" title="How you score" hint={tr("{n} graded titles by stars", { n: s.scored })}>
          <div className="mt-5">
            <VBars rows={s.scored ? s.scoreRows : []} unit="{n} titles" empty="Grade a title to see this." />
          </div>
        </CollapsibleCard>
        <CollapsibleCard id="library-genres" title="Top genres">
          <div className="mt-3">
            {s.genreRows.length ? <HBars rows={s.genreRows} total={items.length} unit="{n} titles" /> : <p className="text-xs text-subtle">{tr("No genres yet.")}</p>}
          </div>
        </CollapsibleCard>
        <CollapsibleCard id="library-authors" title="Authors you read most">
          <div className="mt-3">
            {s.authorRows.length ? (
              <HBars rows={s.authorRows} total={s.read.length} unit="{n} books read" />
            ) : (
              <p className="text-xs text-subtle">{tr("Shows once you’ve read two or more books by the same author.")}</p>
            )}
          </div>
        </CollapsibleCard>
      </section>
    </div>
  );
}
