"use client";

import Link from "next/link";
import { StarIcon } from "@/components/layout/icons";
import { Poster } from "@/features/cinema/ui";
import { libraryKindMeta } from "@/features/library/nav";
import { readStatusMeta, type LibraryItem, type LibraryStatus } from "@/features/library/types";
import { useLocale, useT } from "@/lib/i18n";

/** Your 1–5 star grade. The count is in the label, so it's not shape-only. */
export function Stars({ score, size = "sm" }: { score: number | null; size?: "sm" | "lg" }) {
  const t = useT();
  if (score == null) return <span className="text-subtle">—</span>;
  const full = Math.round(score);
  return (
    <span className={`inline-flex whitespace-nowrap ${size === "lg" ? "text-lg" : "text-sm"} leading-none`} aria-label={t("{v} out of 5", { v: score })} title={`${score} / 5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} aria-hidden className={i < full ? "text-gold" : "text-faint"}>
          <StarIcon className="h-[1em] w-[1em]" />
        </span>
      ))}
    </span>
  );
}

/** Your grade as a badge, the way Cinematography shows its score: darker means higher, and the number is always
 * there, so colour isn't the only cue. Five small stars are hard to compare down a long column; a number isn't. */
export function ScoreBadge({ score, size = "sm" }: { score: number | null; size?: "sm" | "lg" }) {
  const t = useT();
  if (score == null) return <span className="text-subtle">—</span>;
  const tone = score >= 5 ? "bg-ink text-paper" : score >= 4 ? "bg-ink-2 text-paper" : score >= 3 ? "bg-well-2 text-ink-2" : "bg-sunken text-subtle";
  const dims = size === "lg" ? "gap-1 px-2 py-1 text-sm" : "gap-0.5 px-1.5 py-0.5 text-xs";
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-md font-semibold tabular-nums ${dims} ${tone}`} aria-label={t("{v} out of 5", { v: score })} title={`${score} / 5`}>
      <StarIcon className={`${size === "lg" ? "h-3.5 w-3.5" : "h-3 w-3"} ${score >= 3 ? "text-gold" : ""}`} />
      {Number.isInteger(score) ? score : score.toFixed(1)}
    </span>
  );
}

export function ReadStatusPill({ status }: { status: LibraryStatus }) {
  const t = useT();
  const s = readStatusMeta(status);
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${s.pill}`}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {t(s.label)}
    </span>
  );
}

/** Readers' average from the catalogue (Open Library / Google Books), out of 5. `lg` is the table's column, set like
 * Cinematography's IMDb rating: the number reads first, the vote count after it. */
export function ReadersRating({ rating, votes, size = "sm" }: { rating: number | null; votes: number | null; size?: "sm" | "lg" }) {
  const t = useT();
  const locale = useLocale();
  if (rating == null) return <span className="text-subtle">—</span>;
  const title = votes ? t("Readers’ average from {n} ratings", { n: votes }).replace(String(votes), votes.toLocaleString(locale)) : t("Readers’ average");
  const count = votes ? (votes >= 1000 ? `${Math.round(votes / 1000)}K` : String(votes)) : "";
  if (size === "lg") {
    return (
      <span className="inline-flex items-baseline gap-1 whitespace-nowrap" title={title}>
        <StarIcon className="h-3 w-3 self-center text-gold" />
        <span className="text-sm font-semibold tabular-nums text-ink">{rating.toFixed(1)}</span>
        {count ? <span className="text-[11px] tabular-nums text-subtle">{count}</span> : null}
      </span>
    );
  }
  return (
    <span className="whitespace-nowrap text-xs tabular-nums text-ink-2" title={title}>
      ★ {rating.toFixed(1)}
      {count ? <span className="text-subtle"> · {count}</span> : null}
    </span>
  );
}

/** A shelf of covers with title, author and your stars; each links to its type's page. */
export function CoverRow({ list, empty }: { list: LibraryItem[]; empty: string }) {
  const tr = useT();
  if (!list.length) return <p className="text-xs text-subtle">{tr(empty)}</p>;
  return (
    <ul className="flex gap-3 overflow-x-auto pb-1">
      {list.map((t) => (
        <li key={t.id} className="w-24 shrink-0">
          <Link href={`/library/${libraryKindMeta(t.kind).slug}`} className="group block">
            <Poster src={t.cover} title={t.title} className="aspect-[2/3] w-24 text-lg transition group-hover:-translate-y-0.5" />
            <span className="mt-1 block truncate text-xs font-medium text-ink">{t.title}</span>
            <span className="block truncate text-[11px] text-subtle">{t.authors[0] ?? tr(libraryKindMeta(t.kind).label)}</span>
            <Stars score={t.score} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
