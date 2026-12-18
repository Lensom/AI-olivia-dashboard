"use client";

/*
 * Grey placeholders in the shape of what is loading, instead of a "Loading…" line: the page keeps its layout while
 * data arrives, so nothing jumps when it does. Screen readers hear "Loading…" once, from the wrapper.
 */

import { useT } from "@/lib/i18n";

const bar = "animate-pulse rounded-lg bg-well motion-reduce:animate-none";

/** One grey block; size it with classes (`h-4 w-32`). */
export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block ${bar} ${className}`} />;
}

function Loading({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const t = useT();
  return (
    <div role="status" aria-live="polite" className={className}>
      <span className="sr-only">{t("Loading…")}</span>
      {children}
    </div>
  );
}

/** Rows of a list or table: a short and a long bar per row, the long one varying so it doesn't look like stripes. */
export function SkeletonRows({ rows = 6, className = "" }: { rows?: number; className?: string }) {
  return (
    <Loading className={`space-y-2.5 ${className}`}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-4 w-4 shrink-0 rounded-md" />
          <Skeleton className={`h-4 ${["w-2/3", "w-1/2", "w-3/4", "w-2/5"][i % 4]}`} />
          <Skeleton className="ml-auto h-4 w-16 shrink-0" />
        </div>
      ))}
    </Loading>
  );
}

/** Cards in a grid (films, books, places): a cover-like block over two lines. */
export function SkeletonCards({ cards = 8, cover = "aspect-[2/3]", className = "" }: { cards?: number; cover?: string; className?: string }) {
  return (
    <Loading className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 ${className}`}>
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className={`w-full rounded-xl ${cover}`} />
          <Skeleton className="h-3.5 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </Loading>
  );
}

/** A section page before its data: cards with a title bar and rows, the usual shape of Life and Investing pages. */
export function PageSkeleton({ sections = 2, rows = 5 }: { sections?: number; rows?: number }) {
  return (
    <Loading className="space-y-4">
      {Array.from({ length: sections }, (_, s) => (
        <div key={s} className="space-y-3 rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5">
          <Skeleton className="h-5 w-40" />
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className={`h-4 ${["w-2/3", "w-1/2", "w-3/4", "w-2/5"][(i + s) % 4]}`} />
              <Skeleton className="ml-auto h-4 w-14 shrink-0" />
            </div>
          ))}
        </div>
      ))}
    </Loading>
  );
}

/** Stat tiles in a row (the tops of Cinema, Library, Total). */
export function SkeletonTiles({ tiles = 4 }: { tiles?: number }) {
  return (
    <Loading className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {Array.from({ length: tiles }, (_, i) => (
        <div key={i} className="space-y-2 rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-7 w-24" />
        </div>
      ))}
    </Loading>
  );
}
