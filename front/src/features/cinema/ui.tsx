"use client";

import Link from "next/link";
import { cinemaKindMeta } from "@/features/cinema/nav";
import { formatVotes, newSeasons, statusMeta, tagColor, type CinemaStatus, type CinemaTitle } from "@/features/cinema/types";
import { useLocale, useT } from "@/lib/i18n";

/** One title in a short list: a small poster, the title with its type and year, and a value on the right. */
export function MiniRow({ t, right }: { t: CinemaTitle; right: React.ReactNode }) {
  const tr = useT();
  return (
    <li>
      <Link href={`/cinematography/${cinemaKindMeta(t.kind).slug}`} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5 hover:bg-surface">
        <Poster src={t.poster} title={t.title} className="h-10 w-7 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-ink">{t.title}</span>
          <span className="block truncate text-[11px] text-subtle">{[tr(cinemaKindMeta(t.kind).label), t.year].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="shrink-0 text-right text-xs tabular-nums">{right}</span>
      </Link>
    </li>
  );
}

export function Tags({ items, max = 99, className = "" }: { items: string[]; max?: number; className?: string }) {
  if (!items.length) return <span className="text-subtle">—</span>;
  const shown = items.slice(0, max);
  return (
    <span className={`flex flex-wrap gap-1 ${className}`}>
      {shown.map((t) => (
        <span key={t} className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ${tagColor(t)}`}>
          {t}
        </span>
      ))}
      {items.length > shown.length ? (
        <span className="rounded px-1 py-0.5 text-[11px] text-subtle" title={items.slice(max).join(", ")}>
          +{items.length - shown.length}
        </span>
      ) : null}
    </span>
  );
}

export function StatusPill({ status }: { status: CinemaStatus }) {
  const tr = useT();
  const s = statusMeta(status);
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${s.pill}`}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {tr(s.label)}
    </span>
  );
}

/** Your grade: darker means higher, and the number is always shown so colour isn't the only cue. */
export function ScoreBadge({ score, size = "sm" }: { score: number | null; size?: "sm" | "lg" }) {
  if (score == null) return <span className="text-subtle">—</span>;
  const tone =
    score >= 9 ? "bg-ink text-paper" : score >= 7 ? "bg-ink-2 text-paper" : score >= 5 ? "bg-well-2 text-ink-2" : "bg-sunken text-subtle";
  const dims = size === "lg" ? "min-w-9 px-2 py-1 text-sm" : "min-w-7 px-1.5 py-0.5 text-xs";
  return (
    <span className={`inline-block rounded-md text-center font-semibold tabular-nums ${dims} ${tone}`}>
      {Number.isInteger(score) ? score : score.toFixed(1)}
    </span>
  );
}

/** Global IMDb rating with vote count; links to the title on IMDb. */
export function ImdbRating({ rating, votes, imdbId }: { rating: number | null; votes: number | null; imdbId: string }) {
  const tr = useT();
  const locale = useLocale();
  if (rating == null) return <span className="text-subtle">—</span>;
  const body = (
    <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
      <span className="rounded bg-imdb px-1 text-[10px] font-bold text-black">IMDb</span>
      <span className="text-sm font-semibold tabular-nums text-ink">{rating.toFixed(1)}</span>
      {votes ? <span className="text-[11px] tabular-nums text-subtle">{formatVotes(votes)}</span> : null}
    </span>
  );
  return imdbId ? (
    <a href={`https://www.imdb.com/title/${imdbId}/`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="hover:opacity-80" title={tr("{rating} from {votes} votes — open on IMDb", { rating, votes: votes?.toLocaleString(locale) ?? "?" })}>
      {body}
    </a>
  ) : (
    body
  );
}

/** Seasons watched out of those released, e.g. "4 / 5", with a "+1 new" note when you're behind. */
export function SeasonsWatched({ watched, total }: { watched: number | null; total: number | null }) {
  const tr = useT();
  if (watched == null) return <span className="text-subtle">{total ? `— / ${total}` : "—"}</span>;
  const behind = newSeasons({ seasons: total, watched_seasons: watched });
  return (
    <span className="whitespace-nowrap tabular-nums" title={total ? tr("Watched seasons 1–{watched} of {total}", { watched, total }) : tr("Watched seasons 1–{watched}", { watched })}>
      <span className="font-semibold text-ink">{watched}</span>
      {total ? <span className="text-subtle"> / {total}</span> : null}
      {behind ? <span className="ml-1.5 rounded bg-sky-50 px-1 text-[10px] font-medium text-sky-800">{tr("+{n} new", { n: behind })}</span> : null}
    </span>
  );
}

export function Poster({ src, title, className = "" }: { src: string; title: string; className?: string }) {
  if (!src) {
    return (
      <span
        aria-hidden
        className={`flex items-center justify-center rounded-md bg-gradient-to-br from-well to-line text-[10px] font-semibold text-subtle ${className}`}
      >
        {title.trim().slice(0, 2)}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- TMDB posters; no image optimisation needed for thumbnails
  return <img src={src} alt="" loading="lazy" className={`rounded-md bg-well object-cover ${className}`} />;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const tr = useT();
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/30 px-4 py-10"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`w-full ${wide ? "max-w-3xl" : "max-w-xl"} rounded-2xl border border-black/5 bg-white p-5 shadow-overlay`}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label={tr("Close")} className="rounded-full px-2 text-lg leading-none text-subtle hover:text-ink">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const fieldInput =
  "mt-1 w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-sm text-ink-soft outline-none focus:border-black/25";
export const fieldLabel = "block text-[11px] font-medium text-muted";
