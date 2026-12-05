"use client";

import { useMemo, useState } from "react";
import { CINEMA_KINDS } from "@/features/cinema/nav";
import { isSeries, watchedMinutes, type CinemaKind, type CinemaTitle } from "@/features/cinema/types";
import { MiniRow, ScoreBadge } from "@/features/cinema/ui";
import { HBars, VBars } from "@/features/shared/bar-charts";
import { useLocale, useT } from "@/lib/i18n";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";
/* Bars are HTML, so they take the theme token (SVG charts set colours as attributes and keep literals). */
const BAR = "var(--color-accent)";

function countBy(list: CinemaTitle[], keys: (t: CinemaTitle) => (string | number)[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of list) for (const k of new Set(keys(t))) m.set(String(k), (m.get(String(k)) ?? 0) + 1);
  return m;
}

/** Average score per group (genre, director…), only for groups with at least `min` graded titles. */
function avgBy(list: CinemaTitle[], keys: (t: CinemaTitle) => string[], min: number): { label: string; avg: number; n: number }[] {
  const m = new Map<string, { sum: number; n: number }>();
  for (const t of list) {
    if (t.score == null) continue;
    for (const k of new Set(keys(t))) {
      const cur = m.get(k) ?? { sum: 0, n: 0 };
      cur.sum += t.score;
      cur.n += 1;
      m.set(k, cur);
    }
  }
  return [...m.entries()].filter(([, v]) => v.n >= min).map(([label, v]) => ({ label, avg: v.sum / v.n, n: v.n }));
}

/** Single-series bars of an average score out of 10; the value and title count are always printed. */
function ScoreBars({ rows }: { rows: { label: string; avg: number; n: number }[] }) {
  const t = useT();
  return (
    <ul className="space-y-1.5">
      {rows.map((r) => (
        <li
          key={r.label}
          className="group grid grid-cols-[minmax(0,9rem)_1fr_4.5rem] items-center gap-2 text-xs"
          title={`${r.label}: ${r.avg.toFixed(2)} / 10 · ${t("{n} titles", { n: r.n })}`}
        >
          <span className="truncate text-ink-2">{r.label}</span>
          <span className="h-3 rounded-r bg-sunken">
            <span className="block h-full rounded-r transition-opacity group-hover:opacity-80" style={{ width: `${(r.avg / 10) * 100}%`, background: BAR }} />
          </span>
          <span className="text-right tabular-nums text-muted">
            <span className="font-semibold text-ink">{r.avg.toFixed(1)}</span> · {r.n}
          </span>
        </li>
      ))}
    </ul>
  );
}

const Empty = ({ text }: { text: string }) => {
  const t = useT();
  return <p className="text-xs text-subtle">{t(text)}</p>;
};

/**
 * The Stats tab: charts and insights over all titles or one kind (Films, Series…), chosen with the chips on top.
 * It used to sit collapsed at the bottom of Overview, which made that page three times longer; the lists that
 * aren't statistics (watch next, new seasons) stayed on Overview.
 */
export function CinemaAnalytics({ items }: { items: CinemaTitle[] }) {
  const t = useT();
  const locale = useLocale();
  const [scope, setScope] = useState<CinemaKind | "all">("all");
  const kindsPresent = CINEMA_KINDS.filter((k) => items.some((x) => x.kind === k.kind));

  const a = useMemo(() => {
    const pool = scope === "all" ? items : items.filter((x) => x.kind === scope);
    const seen = pool.filter((x) => x.status !== "planned");
    const watched = pool.filter((x) => x.status === "watched");

    const years = seen.map((x) => x.view_year).filter((y): y is number => y != null);
    const perYear = countBy(seen, (x) => (x.view_year != null ? [x.view_year] : []));
    const yearRows: [string, number][] = [];
    if (years.length) for (let y = Math.min(...years); y <= Math.max(...years); y++) yearRows.push([String(y), perYear.get(String(y)) ?? 0]);

    const decades = seen.map((x) => x.year).filter((y): y is number => y != null).map((y) => Math.floor(y / 10) * 10);
    const perDecade = countBy(seen, (x) => (x.year ? [Math.floor(x.year / 10) * 10] : []));
    const decadeRows: [string, number][] = [];
    if (decades.length)
      for (let d = Math.min(...decades); d <= Math.max(...decades); d += 10) decadeRows.push([t("{d}s", { d }), perDecade.get(String(d)) ?? 0]);

    const scoreCounts = countBy(pool, (x) => (x.score != null ? [Math.round(x.score)] : []));
    const scored = [...scoreCounts.values()].reduce((s, n) => s + n, 0);

    // You vs IMDb: the titles where your grade and the crowd's differ most.
    const paired = pool.filter((x) => x.score != null && x.imdb_rating != null).map((x) => ({ x, diff: x.score! - x.imdb_rating! }));
    const avgDiff = paired.length ? paired.reduce((s, p) => s + p.diff, 0) / paired.length : null;
    const agree = paired.length ? paired.filter((p) => Math.abs(p.diff) <= 1).length / paired.length : null;

    const isFilm = (x: CinemaTitle) => x.tmdb_media === "movie" || (!x.tmdb_media && !isSeries(x.kind));
    const filmMinutes = watched.filter(isFilm).reduce((s, x) => s + watchedMinutes(x), 0);
    const seriesMinutes = seen.filter((x) => !isFilm(x)).reduce((s, x) => s + watchedMinutes(x), 0);
    const filmsWithRuntime = watched.filter((x) => isFilm(x) && x.runtime).length;
    const hoursPerYear = new Map<number, number>();
    for (const x of seen) if (x.view_year != null) hoursPerYear.set(x.view_year, (hoursPerYear.get(x.view_year) ?? 0) + watchedMinutes(x) / 60);
    const hourRows: [string, number][] = yearRows.map(([y]) => [y, Math.round(hoursPerYear.get(Number(y)) ?? 0)]);

    return {
      total: pool.length,
      yearRows,
      decadeRows,
      scoreRows: Array.from({ length: 10 }, (_, i) => [String(i + 1), scoreCounts.get(String(i + 1)) ?? 0] as [string, number]),
      scored,
      genreCount: [...countBy(pool, (x) => x.genres).entries()].sort((p, q) => q[1] - p[1]).slice(0, 8),
      genreAvg: avgBy(pool, (x) => x.genres, 3).sort((p, q) => q.avg - p.avg || q.n - p.n).slice(0, 8),
      studios: [...countBy(seen, (x) => x.studios).entries()].filter((r) => r[1] > 1).sort((p, q) => q[1] - p[1]).slice(0, 8),
      seenCount: seen.length,
      paired: paired.length,
      avgDiff,
      agree,
      above: [...paired].filter((p) => p.diff > 0).sort((p, q) => q.diff - p.diff).slice(0, 5),
      below: [...paired].filter((p) => p.diff < 0).sort((p, q) => p.diff - q.diff).slice(0, 5),
      plannedCount: pool.filter((x) => x.status === "planned").length,
      hours: Math.round((filmMinutes + seriesMinutes) / 60),
      filmHours: Math.round(filmMinutes / 60),
      seriesHours: Math.round(seriesMinutes / 60),
      hourRows: hourRows.some((r) => r[1] > 0) ? hourRows : [],
      avgRuntime: filmsWithRuntime ? Math.round(filmMinutes / filmsWithRuntime) : null,
      dropped: pool.filter((x) => x.status === "dropped").length,
    };
  }, [items, scope, t]);

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-xs font-medium transition ${
      active ? "border-ink bg-ink text-paper" : "border-black/10 bg-white text-ink-2 hover:bg-surface"
    }`;
  const signed = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}`;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-muted">{t("Charts and insights for all titles or one type. {n} titles in view.", { n: a.total })}</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Which titles")}>
          <button type="button" onClick={() => setScope("all")} className={chip(scope === "all")} aria-pressed={scope === "all"}>
            {t("All")}
          </button>
          {kindsPresent.map((k) => (
            <button key={k.kind} type="button" onClick={() => setScope(k.kind)} className={chip(scope === k.kind)} aria-pressed={scope === k.kind}>
              {t(k.label)}
            </button>
          ))}
        </div>
      </div>

      {/* Quick facts */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: t("You vs IMDb"),
            value: a.avgDiff == null ? "—" : signed(a.avgDiff),
            sub: a.avgDiff == null ? t("Fill from TMDB to compare") : a.avgDiff >= 0 ? t("you grade above the crowd on average") : t("you grade below the crowd on average"),
          },
          {
            label: t("Agree with IMDb"),
            value: a.agree == null ? "—" : `${Math.round(a.agree * 100)}%`,
            sub: t("within ±1 point, {n} titles", { n: a.paired }),
          },
          {
            label: t("Time watched, all years"),
            value: a.hours ? t("{n} h", { n: a.hours.toLocaleString(locale) }) : "—",
            sub: a.hours
              ? t("films {f} h · series {s} h", { f: a.filmHours.toLocaleString(locale), s: a.seriesHours.toLocaleString(locale) })
              : t("runtime comes from TMDB"),
          },
          {
            label: t("Watchlist"),
            value: String(a.plannedCount),
            sub: a.dropped ? t("{n} dropped", { n: a.dropped }) : t("planned to watch"),
          },
        ].map((x) => (
          <div key={x.label} className={card}>
            <p className="text-[11px] font-medium text-subtle">{x.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{x.value}</p>
            <p className="mt-0.5 text-xs text-muted">{x.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <div className={card}>
          <h3 className="text-sm font-semibold text-ink">{t("Watched per year")}</h3>
          <p className="mb-5 text-xs text-muted">{t("Titles by the year you watched them")}</p>
          <VBars rows={a.yearRows} unit="{n} titles" empty="Add “year you watched it” to see this." />
        </div>
        <div className={card}>
          <h3 className="text-sm font-semibold text-ink">{t("Hours per year")}</h3>
          <p className="mb-5 text-xs text-muted">
            {a.avgRuntime ? t("Films and series by the year you watched them · avg film {n} min", { n: a.avgRuntime }) : t("Films and series by the year you watched them")}
          </p>
          <VBars rows={a.hourRows} unit="{n} h" empty="Needs runtimes from TMDB and “year you watched it”." />
        </div>
        <div className={card}>
          <h3 className="text-sm font-semibold text-ink">{t("How you score")}</h3>
          <p className="mb-5 text-xs text-muted">{t("{n} graded titles by score, 1–10", { n: a.scored })}</p>
          <VBars rows={a.scored ? a.scoreRows : []} unit="{n} titles" empty="Grade a title to see this." />
        </div>
        <div className={card}>
          <h3 className="text-sm font-semibold text-ink">{t("By release decade")}</h3>
          <p className="mb-5 text-xs text-muted">{t("When the titles you've seen came out")}</p>
          <VBars rows={a.decadeRows} unit="{n} titles" empty="Release years come from TMDB or your import." />
        </div>
        <div className={card}>
          <h3 className="mb-3 text-sm font-semibold text-ink">{t("Top genres")}</h3>
          {a.genreCount.length ? <HBars rows={a.genreCount} total={a.total} unit="{n} titles" /> : <Empty text="No genres yet." />}
        </div>
        <div className={card}>
          <h3 className="text-sm font-semibold text-ink">{t("Best-rated genres")}</h3>
          <p className="mb-3 text-xs text-muted">{t("Your average score, genres with 3+ graded titles")}</p>
          {a.genreAvg.length ? <ScoreBars rows={a.genreAvg} /> : <Empty text="Grade more titles to see this." />}
        </div>
        <div className={card}>
          <h3 className="mb-3 text-sm font-semibold text-ink">{t("Studios")}</h3>
          {a.studios.length ? <HBars rows={a.studios} total={a.seenCount} unit="{n} titles" /> : <Empty text="Shows once a studio appears in two or more titles." />}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <div className={card}>
          <h3 className="text-sm font-semibold text-ink">{t("You liked more than IMDb")}</h3>
          <p className="mb-2 text-xs text-muted">{t("Your hidden gems: biggest gap above the crowd")}</p>
          {a.above.length ? (
            <ul>
              {a.above.map(({ x, diff }) => (
                <MiniRow
                  key={x.id}
                  t={x}
                  right={
                    <>
                      <ScoreBadge score={x.score} /> <span className="text-subtle">IMDb {x.imdb_rating!.toFixed(1)}</span>
                      <span className="block font-semibold text-emerald-700">{signed(diff)}</span>
                    </>
                  }
                />
              ))}
            </ul>
          ) : (
            <Empty text="Nothing yet: needs your score and an IMDb rating." />
          )}
        </div>
        <div className={card}>
          <h3 className="text-sm font-semibold text-ink">{t("You liked less than IMDb")}</h3>
          <p className="mb-2 text-xs text-muted">{t("Overrated for you: biggest gap below the crowd")}</p>
          {a.below.length ? (
            <ul>
              {a.below.map(({ x, diff }) => (
                <MiniRow
                  key={x.id}
                  t={x}
                  right={
                    <>
                      <ScoreBadge score={x.score} /> <span className="text-subtle">IMDb {x.imdb_rating!.toFixed(1)}</span>
                      <span className="block font-semibold text-rose-700">{signed(diff)}</span>
                    </>
                  }
                />
              ))}
            </ul>
          ) : (
            <Empty text="Nothing yet: needs your score and an IMDb rating." />
          )}
        </div>
      </div>
</section>
  );
}
