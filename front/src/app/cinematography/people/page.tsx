"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronIcon } from "@/components/layout/icons";
import { AddToWatchlist } from "@/features/cinema/add-to-watchlist";
import { isSeries, type CinemaPerson, type CinemaTitle } from "@/features/cinema/types";
import { Poster, ScoreBadge } from "@/features/cinema/ui";
import { apiFetch } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";
import { useCinema } from "@/state/cinema-store";
import { SkeletonCards } from "@/components/skeleton";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";
/** How many people show at first and per "Show more"; each batch is looked up on TMDB in one call. */
const PAGE = 12;

type Role = "director" | "actor";
type Fav = { name: string; titles: CinemaTitle[]; avg: number | null };

/**
 * Your favourite directors and actors, by your own scores: at least two titles you've watched, best average first.
 * Series' "directors" are their creators, so directors come from films only.
 */
function favourites(items: CinemaTitle[], role: Role): Fav[] {
  const groups = new Map<string, CinemaTitle[]>();
  for (const t of items) {
    if (t.status !== "watched") continue;
    const names = role === "director" ? (isSeries(t.kind) ? [] : t.directors) : t.actors;
    for (const n of new Set(names)) groups.set(n, [...(groups.get(n) ?? []), t]);
  }
  return [...groups]
    .filter(([, list]) => list.length >= 2)
    .map(([name, titles]): Fav => {
      const scored = titles.filter((t) => t.score != null);
      return { name, titles: [...titles].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)), avg: scored.length ? scored.reduce((s, t) => s + (t.score ?? 0), 0) / scored.length : null };
    })
    .sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0) || b.titles.length - a.titles.length);
}

function PersonCard({ rank, fav, person, loading, role }: { rank: number; fav: Fav; person: CinemaPerson | undefined; loading: boolean; role: Role }) {
  const t = useT();
  const { items } = useCinema();
  const [open, setOpen] = useState(false);
  const watched = new Set(items.filter((x) => x.status === "watched" && x.tmdb_media === "movie").map((x) => x.tmdb_id));
  // Best regarded first: what you'd most likely want to catch up on.
  const unseen = (person?.films ?? []).filter((f) => !watched.has(f.tmdb_id)).sort((a, b) => (b.vote_average ?? 0) * Math.log10(b.vote_count + 10) - (a.vote_average ?? 0) * Math.log10(a.vote_count + 10));

  return (
    <li className={card}>
      <div className="flex items-start gap-3">
        <span className="w-6 shrink-0 pt-1 text-sm font-semibold tabular-nums text-subtle">{rank}</span>
        {person?.profile ? (
          // eslint-disable-next-line @next/next/no-img-element -- TMDB images, as the posters elsewhere
          <img src={person.profile} alt="" className="h-16 w-16 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-sunken text-lg font-semibold text-subtle">{fav.name.slice(0, 1)}</span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink">{fav.name}</p>
          <p className="text-xs text-muted">
            {t("{n} titles", { n: fav.titles.length })}
            {fav.avg != null ? ` · ${t("avg {v}", { v: fav.avg.toFixed(1) })}` : ""}
          </p>
        </div>
      </div>
      <ul className="mt-3 flex gap-2 overflow-hidden">
        {fav.titles.slice(0, 5).map((x) => (
          <li key={x.id} className="relative w-16 shrink-0" title={x.title}>
            <Poster src={x.poster} title={x.title} className="aspect-[2/3] w-16 text-[10px]" />
            <span className="absolute -right-1 -top-1">
              <ScoreBadge score={x.score} />
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-3 border-t border-black/5 pt-2">
        {loading ? (
          <p className="text-xs text-subtle">{t("Looking up their films…")}</p>
        ) : !person ? (
          <p className="text-xs text-subtle">{t("Not found on TMDB.")}</p>
        ) : !unseen.length ? (
          <p className="text-xs font-medium text-emerald-700">{role === "director" ? t("You've seen all their films.") : t("You've seen all their notable films.")}</p>
        ) : (
          <>
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="text-xs font-semibold text-accent hover:underline">
              {t("{n} films you haven't seen", { n: unseen.length })}
              <ChevronIcon className={`ml-1 inline-block h-3 w-3 align-[-1px] transition-transform motion-reduce:transition-none ${open ? "-rotate-90" : "rotate-90"}`} />
            </button>
            {open ? (
              <ul className="mt-2 space-y-1.5">
                {unseen.slice(0, 10).map((f) => (
                  <li key={f.tmdb_id} className="flex items-center gap-2">
                    <Poster src={f.poster} title={f.title} className="aspect-[2/3] w-8 shrink-0 text-[8px]" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs text-ink">{f.title}</span>
                      <span className="block text-[11px] text-subtle">{[f.year, f.vote_average ? `TMDB ${f.vote_average.toFixed(1)}` : ""].filter(Boolean).join(" · ")}</span>
                    </span>
                    <AddToWatchlist tmdbId={f.tmdb_id} animation={f.animation} />
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </div>
    </li>
  );
}

export default function CinemaPeoplePage() {
  const t = useT();
  const { token } = useAuth();
  const { items, isLoaded, loadError, tmdbEnabled } = useCinema();
  const [role, setRole] = useState<Role>("director");
  const all = useMemo(() => favourites(items, role), [items, role]);
  const [shown, setShown] = useState(PAGE);
  const favs = useMemo(() => all.slice(0, shown), [all, shown]);
  const namesKey = favs.map((f) => f.name).join("\n");
  const [loaded, setLoaded] = useState<{ key: string; people: CinemaPerson[] } | null>(null);
  const key = `${role}|${namesKey}`;

  useEffect(() => {
    if (!token || !namesKey || !tmdbEnabled) return;
    let alive = true;
    apiFetch<CinemaPerson[]>("/cinema/people", { token, method: "POST", body: JSON.stringify({ names: namesKey.split("\n"), role }) })
      .then((people) => alive && setLoaded({ key, people }))
      .catch(() => alive && setLoaded({ key, people: [] }));
    return () => {
      alive = false;
    };
  }, [token, namesKey, role, key, tmdbEnabled]);

  if (loadError) return <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800">{t(loadError)}</p>;
  if (!isLoaded) return <SkeletonCards cover="aspect-square" />;

  // While "Show more" looks up the next batch, the people already found stay as they are (same role only: a
  // director's films and an actor's are different lists).
  const fresh = loaded?.key === key;
  const sameRole = loaded?.key.startsWith(`${role}|`) ?? false;
  const byName = new Map((sameRole ? loaded!.people : []).map((p) => [p.name, p]));
  const loadingFor = (name: string) => tmdbEnabled && !fresh && !byName.has(name);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">
          {t("The people behind what you watch, ranked by your own scores (two titles or more), and what of theirs you haven't seen yet.")}
        </p>
        <span className="inline-flex rounded-full border border-black/10 bg-white p-0.5">
          {(["director", "actor"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRole(r);
                setShown(PAGE);
              }}
              aria-pressed={role === r}
              className={`rounded-full px-3 py-1 text-xs font-medium ${role === r ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
            >
              {t(r === "director" ? "Directors" : "Actors")}
            </button>
          ))}
        </span>
      </div>
      {!favs.length ? (
        <p className={`${card} text-center text-sm text-subtle`}>{t("Once you've watched two titles by the same person, they show up here.")}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {favs.map((f, i) => (
            <PersonCard key={`${role}-${f.name}`} rank={i + 1} fav={f} person={byName.get(f.name)} loading={loadingFor(f.name)} role={role} />
          ))}
        </ul>
      )}
      {all.length > shown ? (
        <div className="flex justify-center">
          <button type="button" onClick={() => setShown(shown + PAGE)} className="rounded-full border border-black/10 bg-white px-4 py-1.5 text-sm font-medium text-ink-2 hover:bg-surface">
            {t("Show more")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
