import { isSeries, sameTitle, type CinemaTitle } from "@/features/cinema/types";

/** Mirrors back/app/cinema/top250.py. */
export type TopFilm = {
  rank: number;
  imdb_id: string;
  title: string;
  original_title: string;
  english_title: string;
  year: number;
  imdb_rating: number;
  imdb_votes: number | null;
  tmdb_id: number | null;
  poster: string;
  overview: string;
  animation: boolean;
};

export type TopFilms = { as_of: string; films: TopFilm[] };

/** A film of the chart and the same film in your library, if it's there. */
export type TopEntry = { film: TopFilm; mine: CinemaTitle | null };

/**
 * Finds each film of the chart in your library: by IMDb or TMDB id, else by name and year for titles added by hand
 * or imported without a link. Years may be one apart (festival or wide release). A film you have twice counts as watched
 * if either copy is.
 */
export function matchTop(films: TopFilm[], items: CinemaTitle[]): TopEntry[] {
  const byImdb = new Map<string, CinemaTitle>();
  const byTmdb = new Map<number, CinemaTitle>();
  const unlinked: CinemaTitle[] = [];
  const keep = <K>(map: Map<K, CinemaTitle>, key: K, t: CinemaTitle) => {
    if (map.get(key)?.status !== "watched") map.set(key, t);
  };
  for (const t of items) {
    if (t.imdb_id) keep(byImdb, t.imdb_id, t);
    if (t.tmdb_id && t.tmdb_media === "movie") keep(byTmdb, t.tmdb_id, t);
    if (!t.imdb_id && !t.tmdb_id && !isSeries(t.kind) && t.year != null) unlinked.push(t);
  }
  const byName = (film: TopFilm) => {
    const names = [film.title, film.original_title, film.english_title].filter(Boolean);
    const same = unlinked.filter(
      (t) =>
        Math.abs(t.year! - film.year) <= 1 &&
        [t.title, t.original_title].some((mine) => mine && names.some((name) => sameTitle({ title: mine, year: null }, { title: name, year: null }))),
    );
    return same.find((t) => t.status === "watched") ?? same[0];
  };
  return films.map((film) => {
    const found = [byImdb.get(film.imdb_id), film.tmdb_id ? byTmdb.get(film.tmdb_id) : undefined, byName(film)].filter((t) => t != null);
    return { film, mine: found.find((t) => t.status === "watched") ?? found[0] ?? null };
  });
}

export const isSeen = (e: TopEntry) => e.mine?.status === "watched";

export const decadeOf = (year: number) => Math.floor(year / 10) * 10;

export type Progress = { seen: number; total: number };

export const progress = (entries: TopEntry[]): Progress => ({ seen: entries.filter(isSeen).length, total: entries.length });

/** How far you are in each decade, oldest first. */
export function byDecade(entries: TopEntry[]): (Progress & { decade: number })[] {
  const decades = [...new Set(entries.map((e) => decadeOf(e.film.year)))].sort((a, b) => a - b);
  return decades.map((decade) => ({ decade, ...progress(entries.filter((e) => decadeOf(e.film.year) === decade)) }));
}

export type TopShow = "all" | "watched" | "unseen" | "planned";
export type TopSort = "rank" | "newest" | "oldest" | "score";
export type TopFilters = { q: string; show: TopShow; decade: string };

export function filterTop(entries: TopEntry[], f: TopFilters, sort: TopSort): TopEntry[] {
  const q = f.q.trim().toLowerCase();
  const kept = entries.filter(
    (e) =>
      (f.show === "all" || (f.show === "watched" ? isSeen(e) : f.show === "unseen" ? !isSeen(e) : e.mine?.status === "planned")) &&
      (!f.decade || String(decadeOf(e.film.year)) === f.decade) &&
      (!q || [e.film.title, e.film.original_title, e.film.english_title, e.mine?.title ?? "", String(e.film.year)].some((s) => s.toLowerCase().includes(q))),
  );
  const order: Record<TopSort, (a: TopEntry, b: TopEntry) => number> = {
    rank: () => 0,
    newest: (a, b) => b.film.year - a.film.year,
    oldest: (a, b) => a.film.year - b.film.year,
    // Films without your score go last.
    score: (a, b) => (b.mine?.score ?? -1) - (a.mine?.score ?? -1),
  };
  return kept.sort((a, b) => order[sort](a, b) || a.film.rank - b.film.rank);
}
