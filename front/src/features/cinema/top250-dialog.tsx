"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronIcon } from "@/components/layout/icons";
import { titleFromTmdb } from "@/features/cinema/add-from-tmdb";
import { cinemaKindMeta } from "@/features/cinema/nav";
import { errorText } from "@/features/cinema/title-dialog";
import { isSeen, type TopEntry, type TopFilm } from "@/features/cinema/top250";
import { blankTitle, type CinemaStatus, type CinemaTitle } from "@/features/cinema/types";
import { ImdbRating, Modal, Poster, ScoreBadge, StatusPill } from "@/features/cinema/ui";
import { investingPrimarySaveActive, investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";
import { useCinema } from "@/state/cinema-store";

/** A library title for a film of the chart; without TMDB it's made from what the chart itself says. */
async function newTitle(token: string | null, film: TopFilm, status: CinemaStatus): Promise<CinemaTitle> {
  const kind = film.animation ? "cartoon" : "film";
  if (film.tmdb_id) return { ...(await titleFromTmdb(token, "movie", film.tmdb_id, kind, status)), imdb_id: film.imdb_id };
  return { ...blankTitle(kind, film.title), status, year: film.year, imdb_id: film.imdb_id, imdb_rating: film.imdb_rating, imdb_votes: film.imdb_votes };
}

/** One film of the chart: what it is, and one click to mark it watched or plan it. ← → go through the grid. */
export function TopFilmDialog({ entry, onStep, onClose }: { entry: TopEntry; onStep: (by: 1 | -1) => void; onClose: () => void }) {
  const t = useT();
  const { token } = useAuth();
  const { update } = useCinema();
  const { film, mine } = entry;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const thisYear = new Date().getFullYear();

  // Focus goes into the window, so its Escape works, and back to the film's tile on closing.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => before?.focus();
  }, []);

  const step = (by: 1 | -1) => {
    setError(null);
    onStep(by);
  };

  /** `viewYear` null: seen some time ago, so it doesn't land in this year's film stats. */
  async function mark(status: CinemaStatus, viewYear: number | null) {
    setBusy(true);
    setError(null);
    try {
      const added = mine ? null : { ...(await newTitle(token, film, status)), view_year: viewYear };
      await update((list) => {
        if (mine) return list.map((x) => (x.id === mine.id ? { ...x, status, view_year: viewYear ?? x.view_year } : x));
        return list.some((x) => x.imdb_id === film.imdb_id) ? list : [added!, ...list];
      });
      // Out of the way of the "How was it?" card, and the tile is seen turning to colour.
      if (status === "watched") onClose();
    } catch (e) {
      setError(t(errorText(e, "Could not save.")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`${film.rank}. ${film.title}`} onClose={onClose}>
      <div
        ref={box}
        tabIndex={-1}
        className="outline-none!"
        onKeyDown={(e) => {
          if (busy || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
          e.preventDefault();
          step(e.key === "ArrowRight" ? 1 : -1);
        }}
      >
        <div className="flex gap-4">
          <Poster src={film.poster} title={film.title} className="aspect-[2/3] w-28 shrink-0 self-start text-lg sm:w-40" />
          <div className="min-w-0 flex-1 space-y-2.5">
            <p className="text-sm text-muted">{[film.english_title !== film.title ? film.english_title : "", film.year].filter(Boolean).join(" · ")}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <ImdbRating rating={film.imdb_rating} votes={film.imdb_votes} imdbId={film.imdb_id} />
              {mine?.score != null ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                  {t("Your score")} <ScoreBadge score={mine.score} />
                </span>
              ) : null}
              {mine ? <StatusPill status={mine.status} /> : null}
            </div>
            {film.overview ? <p className="max-h-48 overflow-y-auto text-sm leading-relaxed text-ink-2">{film.overview}</p> : null}
          </div>
        </div>
        {error ? <p className="mt-3 text-xs text-rose-700">{error}</p> : null}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-black/5 pt-4">
          {isSeen(entry) ? null : (
            <>
              <button type="button" disabled={busy} onClick={() => void mark("watched", thisYear)} className={`${investingPrimarySaveActive} disabled:opacity-40`}>
                {t("Watched in {year}", { year: thisYear })}
              </button>
              <button type="button" disabled={busy} onClick={() => void mark("watched", null)} className={`${investingToolbarBtn} disabled:opacity-40`}>
                {t("Seen it before")}
              </button>
              {mine ? null : (
                <button type="button" disabled={busy} onClick={() => void mark("planned", null)} className={`${investingToolbarBtn} disabled:opacity-40`}>
                  {t("Add to watchlist")}
                </button>
              )}
            </>
          )}
          {mine ? (
            <Link href={`/cinematography/${cinemaKindMeta(mine.kind).slug}?open=${mine.id}`} className={investingToolbarBtn}>
              {t("Edit")}
            </Link>
          ) : null}
          <span className="ml-auto flex gap-1">
            {([-1, 1] as const).map((by) => (
              <button
                key={by}
                type="button"
                disabled={busy}
                onClick={() => step(by)}
                aria-label={t(by === 1 ? "Next film" : "Previous film")}
                className="rounded-full border border-black/10 bg-white p-2 text-ink-2 hover:bg-surface disabled:opacity-40"
              >
                <ChevronIcon className={`h-3.5 w-3.5 ${by === 1 ? "" : "rotate-180"}`} />
              </button>
            ))}
          </span>
        </div>
      </div>
    </Modal>
  );
}
