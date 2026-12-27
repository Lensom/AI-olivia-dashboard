"use client";

/* Cinematography and Library while they load: the two sections share their layouts, so they share these. */

import { ChipsSkeleton, FilterRowSkeleton, Loading, Skeleton, skeletonCard, StripSkeleton, times, unevenWidth } from "@/components/skeleton";

const card = `${skeletonCard} p-4 sm:p-5`;

/** The list of titles as a table; on phones, as the cards the page shows there. `cover` is the poster's size in a row. */
export function TitlesTableSkeleton({ cover, rows = 10 }: { cover: string; rows?: number }) {
  return (
    <Loading>
      <div className="space-y-2 sm:hidden">
        {times(6, (i) => (
          <div key={i} className="flex gap-3 rounded-2xl border border-black/5 bg-white/90 p-2.5 shadow-lift">
            <Skeleton className="h-[84px] w-14 shrink-0 rounded-md" />
            <div className="min-w-0 flex-1 space-y-2 pt-1">
              <Skeleton className={`h-4 ${unevenWidth(i)}`} />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
            <Skeleton className="h-5 w-7 shrink-0 rounded-md" />
          </div>
        ))}
      </div>
      <div className="hidden overflow-hidden rounded-xl border border-black/5 sm:block">
        <div className="h-8 bg-surface" />
        <div className="divide-y divide-black/5 bg-white">
          {times(rows, (i) => (
            <div key={i} className="flex items-center gap-6 px-3 py-2.5">
              <Skeleton className="ml-1 h-[18px] w-[18px] shrink-0 rounded-md" />
              <div className="flex min-w-0 flex-[2.5] items-center gap-2.5">
                <Skeleton className={`shrink-0 rounded-md ${cover}`} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className={`h-4 ${unevenWidth(i)}`} />
                  <Skeleton className="h-3 w-2/5" />
                </div>
              </div>
              <div className="flex flex-1 gap-1">
                <Skeleton className="h-5 w-14 rounded" />
                <Skeleton className="h-5 w-12 rounded" />
              </div>
              <Skeleton className="h-5 w-24 shrink-0 rounded-full" />
              <Skeleton className="h-7 w-9 shrink-0 rounded-md" />
              <Skeleton className="h-4 w-16 shrink-0" />
              <Skeleton className="hidden h-4 w-10 shrink-0 md:block" />
              <Skeleton className="hidden h-4 w-10 shrink-0 md:block" />
              <div className="hidden flex-[1.5] gap-1 lg:flex">
                <Skeleton className="h-5 w-24 rounded" />
                <Skeleton className="h-5 w-20 rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Loading>
  );
}

/** The same list as a grid of posters or covers. */
export function PosterGridSkeleton() {
  return (
    <Loading className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
      {times(12, (i) => (
        <div key={i}>
          <Skeleton className="aspect-[2/3] w-full rounded-md" />
          <Skeleton className={`mt-2 h-4 ${unevenWidth(i)}`} />
          <Skeleton className="mt-1.5 h-3 w-1/2" />
        </div>
      ))}
    </Loading>
  );
}

/** Overview: totals, a shelf of posters, the random picker, then `lists` short lists side by side. */
export function MediaOverviewSkeleton({ lists }: { lists: 2 | 3 }) {
  return (
    <Loading className="space-y-5">
      <StripSkeleton columns={4} />
      <div className={card}>
        <Skeleton className="mb-3 h-5 w-32" />
        <div className="flex gap-4 overflow-hidden">
          {times(8, (i) => (
            <div key={i} className="w-28 shrink-0 sm:w-32">
              <Skeleton className="aspect-[2/3] w-full rounded-md" />
              <Skeleton className="mt-2 h-4 w-3/4" />
              <Skeleton className="mt-1.5 h-3 w-1/2" />
            </div>
          ))}
        </div>
      </div>
      <div className={`${card} flex flex-wrap items-center justify-between gap-3`}>
        <Skeleton className="h-5 w-48" />
        <ChipsSkeleton chips={4} />
      </div>
      <div className={`grid grid-cols-1 gap-3 ${lists === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
        {times(lists, (l) => (
          <div key={l} className={card}>
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mb-2 mt-2 h-3 w-48 max-w-full" />
            {times(5, (i) => (
              <div key={i} className="flex items-center gap-2.5 px-1 py-1.5">
                <Skeleton className="h-10 w-7 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className={`h-3.5 ${unevenWidth(i + l)}`} />
                  <Skeleton className="h-3 w-1/3" />
                </div>
                <Skeleton className="h-3.5 w-12 shrink-0" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** Stats: a chip per year, then the year's banner, its best five, two facts and the wall of posters. */
export function YearStatsSkeleton() {
  return (
    <Loading className="space-y-5">
      <ChipsSkeleton chips={7} />
      <div className={`${card} sm:p-7`}>
        <Skeleton className="h-3 w-32" />
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {times(4, (i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-9 w-20" />
              <Skeleton className="h-3 w-24" />
            </div>
          ))}
        </div>
      </div>
      <div className={card}>
        <Skeleton className="h-4 w-28" />
        <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
          {times(5, (i) => (
            <div key={i} className={i > 2 ? "hidden sm:block" : ""}>
              <Skeleton className="aspect-[2/3] w-full rounded-md" />
              <Skeleton className="mt-1.5 h-3 w-3/4" />
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {times(2, (i) => (
          <div key={i} className={`${card} space-y-2`}>
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        ))}
      </div>
      <div className={card}>
        <Skeleton className="h-4 w-56 max-w-full" />
        <div className="mt-3 grid grid-cols-5 gap-1.5 sm:grid-cols-8 lg:grid-cols-12">
          {times(24, (i) => (
            <Skeleton key={i} className="aspect-[2/3] w-full rounded-md" />
          ))}
        </div>
      </div>
    </Loading>
  );
}

/** People: a photo and a name over the five best posters. */
export function PeopleSkeleton() {
  return (
    <Loading className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-4 w-96 max-w-full" />
        <Skeleton className="h-7 w-36 rounded-full" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {times(6, (i) => (
          <div key={i} className={card}>
            <div className="flex items-center gap-3">
              <Skeleton className="h-4 w-4 shrink-0" />
              <Skeleton className="h-16 w-16 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className={`h-4 ${unevenWidth(i)}`} />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
            <div className="mt-3 flex gap-2 overflow-hidden">
              {times(5, (p) => (
                <Skeleton key={p} className="aspect-[2/3] w-16 shrink-0 rounded-md" />
              ))}
            </div>
            <Skeleton className="mt-5 h-3 w-40" />
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** Coming up: cards by date, each row a day, a small poster and a title. */
export function UpcomingSkeleton() {
  return (
    <Loading className="space-y-5">
      <Skeleton className="h-4 w-full max-w-3xl" />
      {[2, 4, 3].map((rows, s) => (
        <div key={s} className={card}>
          <Skeleton className="h-4 w-28" />
          <div className="mt-1 divide-y divide-black/5">
            {times(rows, (i) => (
              <div key={i} className="flex items-center gap-3 py-2">
                <Skeleton className="h-7 w-14 shrink-0" />
                <Skeleton className="aspect-[2/3] w-9 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className={`h-4 ${["w-1/3", "w-1/4", "w-2/5"][i % 3]}`} />
                  <Skeleton className="h-3 w-32" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </Loading>
  );
}

/** Top 250: the progress card, the filters and the dense wall of posters. */
export function TopWallSkeleton() {
  return (
    <Loading className="space-y-5">
      <div className={`${card} space-y-4`}>
        <div className="flex items-end justify-between gap-3">
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-7 w-32 rounded-full" />
        </div>
        <Skeleton className="h-2 w-full rounded-full" />
        <div className="grid grid-cols-3 gap-3">
          {times(3, (i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-12" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-1 w-full rounded-full" />
            </div>
          ))}
        </div>
        <ChipsSkeleton chips={8} />
      </div>
      <FilterRowSkeleton chips={2} />
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-2.5 md:grid-cols-8 xl:grid-cols-10">
        {times(40, (i) => (
          <Skeleton key={i} className="aspect-[2/3] w-full rounded-md" />
        ))}
      </div>
    </Loading>
  );
}

/** Tops: numbered lists, three to a row. */
export function TopsSkeleton() {
  return (
    <Loading className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <Skeleton className="h-7 w-24 rounded-full" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {times(6, (l) => (
          <div key={l} className={card}>
            <Skeleton className="mb-2 h-5 w-40" />
            {times(5, (i) => (
              <div key={i} className="flex items-center gap-2.5 py-1.5">
                <Skeleton className="ml-1 h-4 w-4 shrink-0" />
                <Skeleton className="h-10 w-7 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className={`h-4 ${unevenWidth(i + l)}`} />
                  <Skeleton className="h-3 w-1/3" />
                </div>
                <Skeleton className="h-5 w-7 shrink-0 rounded-md" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** Achievements: three summary cards, then cards with a round medal. */
export function AchievementsSkeleton() {
  return (
    <Loading className="space-y-5">
      <SummaryCards className="grid-cols-1" />
      {times(2, (g) => (
        <div key={g}>
          <Skeleton className="mb-3 h-4 w-32" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {times(3, (i) => (
              <div key={i} className={`${skeletonCard} flex gap-4 p-4`}>
                <Skeleton className="h-[72px] w-[72px] shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className={`h-4 ${unevenWidth(i + g)}`} />
                  <Skeleton className="h-3 w-3/4" />
                  <Skeleton className="h-5 w-32 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </Loading>
  );
}

/** Franchises and book series: summary cards, chips, then a round badge over a strip of parts. */
export function SetsSkeleton() {
  return (
    <Loading className="space-y-5">
      <SummaryCards className="grid-cols-2" />
      <ChipsSkeleton chips={4} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {times(4, (i) => (
          <div key={i} className={`${skeletonCard} p-4`}>
            <div className="flex items-center gap-4">
              <Skeleton className="h-[84px] w-[84px] shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className={`h-5 ${unevenWidth(i)}`} />
                <Skeleton className="h-4 w-40 rounded-full" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            <div className="mt-3 flex gap-2 overflow-hidden">
              {times(6, (p) => (
                <Skeleton key={p} className="aspect-[2/3] w-16 shrink-0 rounded-md" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </Loading>
  );
}

function SummaryCards({ className }: { className: string }) {
  return (
    <div className={`grid gap-3 lg:grid-cols-3 ${className}`}>
      {times(3, (i) => (
        <div key={i} className={`${card} space-y-2.5 ${i === 2 && className === "grid-cols-2" ? "col-span-2 lg:col-span-1" : ""}`}>
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-2 w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}
