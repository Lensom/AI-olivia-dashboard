"use client";

/*
 * Grey placeholders in the shape of what is loading, instead of a "Loading…" line: the page keeps its layout while
 * data arrives, so nothing jumps when it does. These are the parts; each page's own shape, built from them, is in
 * components/skeletons/ (media, life, investing). When a page's layout changes, its skeleton changes with it.
 */

import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";

/** One grey block; size it with classes (`h-4 w-32`). */
export function Skeleton({ className = "" }: { className?: string }) {
  const round = className.includes("rounded") ? "" : "rounded-lg";
  return <span aria-hidden className={`block animate-pulse bg-well motion-reduce:animate-none ${round} ${className}`} />;
}

/** The wrapper of a whole skeleton: screen readers hear "Loading…" once, whatever is drawn inside. */
export function Loading({ children, className = "" }: { children: ReactNode; className?: string }) {
  const t = useT();
  return (
    <div role="status" aria-live="polite" className={className}>
      <span className="sr-only">{t("Loading…")}</span>
      {children}
    </div>
  );
}

export const skeletonCard = "rounded-2xl border border-black/5 bg-white/90 shadow-card";

/** `n` copies of something, by index. */
export const times = (n: number, draw: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => draw(i));

/** Text of uneven length, so rows don't look like stripes. */
export const unevenWidth = (i: number) => ["w-2/3", "w-1/2", "w-3/4", "w-2/5"][i % 4];

/** A row of filter chips or buttons. */
export function ChipsSkeleton({ chips = 5, className = "" }: { chips?: number; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-2 overflow-hidden ${className}`}>
      {times(chips, (i) => (
        <Skeleton key={i} className={`h-7 rounded-full ${["w-16", "w-24", "w-20"][i % 3]}`} />
      ))}
    </div>
  );
}

/** Search on the left, chips after it, the sort on the right: the filter row of a long list. */
export function FilterRowSkeleton({ chips = 3 }: { chips?: number }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Skeleton className="h-8 w-full rounded-full sm:w-60" />
      <ChipsSkeleton chips={chips} />
      <Skeleton className="ml-auto hidden h-7 w-36 rounded-full sm:block" />
    </div>
  );
}

/** One strip with a label, a value and a detail per column, as on the tops of Overview, Must visit and Purchases. */
export function StripSkeleton({ columns = 3 }: { columns?: 3 | 4 }) {
  return (
    <div className={`${skeletonCard} grid gap-4 p-4 sm:px-5 ${columns === 4 ? "grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3"}`}>
      {times(columns, (i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-3 w-32 max-w-full" />
        </div>
      ))}
    </div>
  );
}

/** Rows with a mark, a text and a value, divided by lines: the inside of a list card. */
export function ListRowsSkeleton({ rows = 5, mark = "h-5 w-5 rounded-full" }: { rows?: number; mark?: string | null }) {
  return (
    <div className="divide-y divide-black/5">
      {times(rows, (i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-2.5">
          {mark ? <Skeleton className={`shrink-0 ${mark}`} /> : null}
          <div className="min-w-0 flex-1">
            <Skeleton className={`h-4 ${unevenWidth(i)}`} />
          </div>
          <Skeleton className="h-4 w-12 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** A card with a title line and rows under it. */
export function ListCardSkeleton({ rows = 5, mark }: { rows?: number; mark?: string | null }) {
  return (
    <div className={`${skeletonCard} overflow-hidden`}>
      <div className="flex items-center gap-3 border-b border-black/5 px-4 py-3.5">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-3 w-12" />
      </div>
      <ListRowsSkeleton rows={rows} mark={mark} />
    </div>
  );
}

/** A few rows inside a card that is already drawn. */
export function SkeletonRows({ rows = 6, className = "" }: { rows?: number; className?: string }) {
  return (
    <Loading className={`space-y-2.5 ${className}`}>
      {times(rows, (i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-4 w-4 shrink-0 rounded-md" />
          <Skeleton className={`h-4 ${unevenWidth(i)}`} />
          <Skeleton className="ml-auto h-4 w-16 shrink-0" />
        </div>
      ))}
    </Loading>
  );
}
