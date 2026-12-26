"use client";

import { useEffect, useMemo, useState } from "react";
import { SkeletonCards } from "@/components/skeleton";
import { byDecade, filterTop, isSeen, matchTop, progress, type TopEntry, type TopFilms, type TopFilters, type TopShow, type TopSort } from "@/features/cinema/top250";
import { TopFilmDialog } from "@/features/cinema/top250-dialog";
import { Poster, ScoreBadge } from "@/features/cinema/ui";
import { investingToolbarBtn, scrollRow } from "@/features/investing/ui/investing-classes";
import { useStoredState, useUrlFilters } from "@/features/shared/url-filters";
import { apiFetch } from "@/lib/api";
import { filterSearch, filterSelect } from "@/lib/filter-classes";
import { useLocale, useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";
import { useCinema } from "@/state/cinema-store";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";
const NO_FILTERS: TopFilters = { q: "", show: "all", decade: "" };
const URL_KEYS = { q: "q", show: "show", decade: "decade" };
const SHOW: { value: TopShow; label: string }[] = [
  { value: "all", label: "All" },
  { value: "watched", label: "Watched" },
  { value: "unseen", label: "Not watched" },
  { value: "planned", label: "Plan to watch" },
];
const SORTS: { value: TopSort; label: string }[] = [
  { value: "rank", label: "Place in the chart" },
  { value: "score", label: "Your score" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
];

/** A poster of the wall: in colour once watched, grey until then (its colours show under the pointer). */
function Tile({ entry, onOpen }: { entry: TopEntry; onOpen: () => void }) {
  const t = useT();
  const { film, mine } = entry;
  const seen = isSeen(entry);
  const planned = mine?.status === "planned";
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        title={`${film.rank}. ${film.title} (${film.year})`}
        aria-label={`${film.rank}. ${film.title}, ${film.year}. ${t(seen ? "Watched" : planned ? "Plan to watch" : "Not watched")}`}
        className="group relative block w-full rounded-md transition hover:-translate-y-0.5 hover:shadow-pop focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      >
        <Poster
          src={film.poster}
          title={film.title}
          className={`aspect-[2/3] w-full transition duration-500 motion-reduce:transition-none ${
            seen ? "" : "opacity-55 grayscale group-hover:opacity-100 group-hover:grayscale-0 group-focus-visible:opacity-100 group-focus-visible:grayscale-0"
          }`}
        />
        <span className="absolute left-1 top-1 rounded bg-scrim/70 px-1 text-[10px] font-semibold tabular-nums text-on-strong">{film.rank}</span>
        {seen && mine?.score != null ? (
          <span className="absolute bottom-1 right-1">
            <ScoreBadge score={mine.score} />
          </span>
        ) : null}
        {planned ? <span aria-hidden className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border border-white bg-amber-500" /> : null}
      </button>
    </li>
  );
}

function Bar({ seen, total, className }: { seen: number; total: number; className: string }) {
  return (
    <span aria-hidden className={`block overflow-hidden rounded-full bg-well ${className}`}>
      <span className="block h-full rounded-full bg-emerald-500 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${total ? (seen / total) * 100 : 0}%` }} />
    </span>
  );
}

export default function Top250Page() {
  const t = useT();
  const locale = useLocale();
  const { token } = useAuth();
  const { items, isLoaded, loadError } = useCinema();
  const [top, setTop] = useState<TopFilms | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [filters, setFilters] = useUrlFilters<TopFilters>("olivia.cinema.top-250.filters", NO_FILTERS, URL_KEYS);
  const [{ sort }, setSort] = useStoredState<{ sort: TopSort }>("olivia.cinema.top-250.sort", { sort: "rank" });
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    apiFetch<TopFilms>("/cinema/top250", { token })
      .then((d) => alive && setTop(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [token, attempt]);

  const entries = useMemo(() => matchTop(top?.films ?? [], items), [top, items]);
  const visible = useMemo(() => filterTop(entries, filters, sort), [entries, filters, sort]);
  const decades = useMemo(() => byDecade(entries), [entries]);

  if (loadError) return <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800">{t(loadError)}</p>;
  if (failed) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
        {t("Could not load the chart.")}
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            setAttempt(attempt + 1);
          }}
          className={investingToolbarBtn}
        >
          {t("Try again")}
        </button>
      </div>
    );
  }
  if (!isLoaded || !top) return <SkeletonCards cards={18} />;

  const all = progress(entries);
  const unseen = visible.filter((e) => !isSeen(e));
  const open = entries.find((e) => e.film.imdb_id === openId);
  const anyFilter = filters.q.trim() !== "" || filters.show !== "all" || filters.decade !== "";

  /** The next film of the grid as it's filtered now, round from the last to the first. */
  function step(by: 1 | -1) {
    if (!visible.length) return;
    const at = visible.findIndex((e) => e.film.imdb_id === openId);
    const next = at < 0 ? 0 : (at + by + visible.length) % visible.length;
    setOpenId(visible[next].film.imdb_id);
  }

  return (
    <div className="space-y-5">
      <section className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="text-sm text-muted">
            <span className="mr-2 text-3xl font-semibold tabular-nums text-ink">
              {all.seen} / {all.total}
            </span>
            {t("watched, {pct}%", { pct: Math.round((all.seen / all.total) * 100) })}
          </p>
          <button
            type="button"
            disabled={!unseen.length}
            onClick={() => setOpenId(unseen[Math.floor(Math.random() * unseen.length)].film.imdb_id)}
            className={`${investingToolbarBtn} disabled:opacity-40`}
          >
            {t("Pick a film for me")}
          </button>
        </div>
        <Bar {...all} className="h-2" />
        <dl className="grid grid-cols-3 gap-3">
          {[10, 50, 100].map((n) => {
            const p = progress(entries.filter((e) => e.film.rank <= n));
            return (
              <div key={n} className="space-y-1">
                <dt className="text-xs text-muted">{t("Top {count}", { count: n })}</dt>
                <dd className="text-sm font-semibold tabular-nums text-ink">
                  {p.seen} / {p.total}
                  <Bar {...p} className="mt-1.5 h-1" />
                </dd>
              </div>
            );
          })}
        </dl>
        <div className={scrollRow} role="group" aria-label={t("Decade")}>
          {decades.map((d) => {
            const on = filters.decade === String(d.decade);
            return (
              <button
                key={d.decade}
                type="button"
                aria-pressed={on}
                onClick={() => setFilters({ decade: on ? "" : String(d.decade) })}
                className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium tabular-nums ${on ? "bg-ink text-paper" : "border border-black/10 bg-white text-ink-2 hover:bg-surface"}`}
              >
                {t("{decade}s", { decade: d.decade })}{" "}
                <span className={on ? "" : "text-subtle"}>
                  {d.seen}/{d.total}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex max-w-full overflow-x-auto rounded-full border border-black/10 bg-white p-0.5">
          {SHOW.map((s) => (
            <button
              key={s.value}
              type="button"
              onClick={() => setFilters({ show: s.value })}
              aria-pressed={filters.show === s.value}
              className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${filters.show === s.value ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
            >
              {t(s.label)}
            </button>
          ))}
        </span>
        <select value={sort} onChange={(e) => setSort({ sort: e.target.value as TopSort })} aria-label={t("Sort")} className={filterSelect}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {t(s.label)}
            </option>
          ))}
        </select>
        {anyFilter ? (
          <button type="button" onClick={() => setFilters(NO_FILTERS)} className="text-xs text-muted underline hover:text-ink">
            {t("Clear all")}
          </button>
        ) : null}
        <input type="search" value={filters.q} onChange={(e) => setFilters({ q: e.target.value })} placeholder={t("Search")} aria-label={t("Search")} className={filterSearch} />
      </div>

      {visible.length ? (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-2.5 md:grid-cols-8 xl:grid-cols-10">
          {visible.map((e) => (
            <Tile key={e.film.imdb_id} entry={e} onOpen={() => setOpenId(e.film.imdb_id)} />
          ))}
        </ul>
      ) : (
        <p className={`${card} text-center text-sm text-subtle`}>{t("Nothing found.")}</p>
      )}

      <p className="text-xs text-subtle">
        {t("Places as of {date}; ratings are updated daily.", { date: new Date(`${top.as_of}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }) })}
      </p>

      {open ? <TopFilmDialog entry={open} onStep={step} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}
