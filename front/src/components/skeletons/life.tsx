"use client";

/* Life pages while they load, each in the shape of its own page. */

import { ChipsSkeleton, FilterRowSkeleton, ListCardSkeleton, ListRowsSkeleton, Loading, Skeleton, skeletonCard, StripSkeleton, times, unevenWidth } from "@/components/skeleton";

const card = `${skeletonCard} p-4 sm:p-5`;

/** Tasks: the board's columns; on phones, the tabs and one column. */
export function TasksSkeleton() {
  return (
    <Loading className="space-y-5">
      <Skeleton className="h-14 w-full rounded-2xl sm:hidden" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[4, 2, 3, 3].map((n, c) => (
          <div key={c} className={`rounded-2xl border border-black/5 bg-white/40 p-3 sm:min-h-[260px] ${c ? "hidden sm:block" : ""}`}>
            <Skeleton className="mb-3 hidden h-4 w-24 sm:block" />
            <div className="space-y-2">
              {times(n, (i) => (
                <div key={i} className="flex items-center gap-2.5 rounded-xl border border-black/5 bg-white px-3 py-2.5">
                  <Skeleton className="h-5 w-5 shrink-0 rounded-full" />
                  <Skeleton className={`h-4 ${unevenWidth(i + c)}`} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** Plans: a small card per year, then groups of goals. */
export function PlansSkeleton() {
  return (
    <Loading className="space-y-5">
      <div className="flex gap-2 overflow-hidden">
        {times(7, (i) => (
          <Skeleton key={i} className="h-[52px] w-[84px] shrink-0 rounded-xl" />
        ))}
      </div>
      <ChipsSkeleton chips={4} />
      <div className="mx-auto max-w-3xl space-y-4">
        <ListCardSkeleton rows={5} />
        <ListCardSkeleton rows={4} />
      </div>
    </Loading>
  );
}

/** Improvements: totals, the focus row, then the areas beside their lists. */
export function ImprovementsSkeleton() {
  return (
    <Loading className="space-y-5">
      <StripSkeleton />
      <div className="space-y-2">
        <Skeleton className="h-4 w-24" />
        <div className="flex gap-2.5 overflow-hidden">
          {times(4, (i) => (
            <Skeleton key={i} className="h-16 w-64 shrink-0 rounded-xl" />
          ))}
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <div className="hidden space-y-2 lg:block">
          {times(8, (i) => (
            <Skeleton key={i} className="h-11 w-full rounded-xl" />
          ))}
        </div>
        <div className="min-w-0 space-y-4">
          <FilterRowSkeleton chips={3} />
          <ListCardSkeleton rows={5} />
          <ListCardSkeleton rows={4} />
        </div>
      </div>
    </Loading>
  );
}

/** Purchases: totals, filters, then a card per shopping list. */
export function PurchasesSkeleton() {
  return (
    <Loading className="space-y-5">
      <StripSkeleton />
      <FilterRowSkeleton chips={3} />
      <div className="space-y-4">
        <ListCardSkeleton rows={5} />
        <ListCardSkeleton rows={4} />
      </div>
    </Loading>
  );
}

/** Must visit: totals, filters, then wide photos with the name written on them. */
export function PlacesSkeleton() {
  return (
    <Loading className="space-y-5">
      <StripSkeleton />
      <Skeleton className="h-11 w-full rounded-2xl" />
      <FilterRowSkeleton chips={3} />
      <ChipsSkeleton chips={6} />
      <Skeleton className="h-6 w-64 max-w-full" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {times(8, (i) => (
          <div key={i} className={`${skeletonCard} overflow-hidden`}>
            <Skeleton className="aspect-[4/3] w-full rounded-none" />
            <div className="space-y-1.5 px-3 py-3">
              <Skeleton className="h-3 w-full" />
              <Skeleton className={`h-3 ${unevenWidth(i)}`} />
            </div>
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** Collecting: tabs, search and statuses, then a card per category. */
export function CollectionSkeleton() {
  return (
    <Loading className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-8 w-44 rounded-full" />
        <Skeleton className="h-8 w-full rounded-full sm:w-60" />
        <ChipsSkeleton chips={5} className="w-full" />
      </div>
      <div className="space-y-3">
        {[4, 3, 3].map((rows, i) => (
          <ListCardSkeleton key={i} rows={rows} mark="h-2.5 w-2.5 rounded-full" />
        ))}
      </div>
    </Loading>
  );
}

/** Games: one long list of a title and a year. */
export function GamesSkeleton() {
  return (
    <Loading className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-8 w-full rounded-full sm:w-56" />
        <Skeleton className="ml-auto h-8 w-32 rounded-full" />
      </div>
      <div className={`${skeletonCard} overflow-hidden`}>
        <ListRowsSkeleton rows={14} mark={null} />
      </div>
    </Loading>
  );
}

/** The percentage and the long bar that open a roadmap and a month. */
function ProgressCard({ month = false }: { month?: boolean }) {
  return (
    <div className={`${card} flex flex-wrap items-center gap-x-4 gap-y-2`}>
      <div className="space-y-2">
        {month ? <Skeleton className="h-5 w-32" /> : null}
        <Skeleton className="h-9 w-20" />
      </div>
      <div className="min-w-[180px] flex-1 space-y-2">
        <Skeleton className="h-2.5 w-full rounded-full" />
        <Skeleton className="h-3 w-40" />
      </div>
      <ChipsSkeleton chips={2} />
    </div>
  );
}

/** The tickable boxes of a roadmap topic. */
function TopicBoxes({ n }: { n: number }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {times(n, (i) => (
        <div key={i} className="flex gap-2.5 rounded-lg border border-black/10 bg-white px-3 py-2.5">
          <Skeleton className="h-[18px] w-[18px] shrink-0 rounded" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className={`h-4 ${unevenWidth(i)}`} />
            <Skeleton className="h-3 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** One roadmap: progress, then topics along the line. */
export function RoadmapSkeleton() {
  return (
    <Loading className="space-y-5">
      <Skeleton className="h-4 w-full max-w-3xl" />
      <ProgressCard />
      <div className="relative space-y-6 pl-9 before:absolute before:bottom-2 before:left-[11px] before:top-2 before:w-0.5 before:bg-line">
        {[6, 3, 6].map((n, s) => (
          <div key={s} className="relative space-y-3">
            <Skeleton className="absolute -left-9 top-0 h-6 w-6 rounded-full" />
            <Skeleton className="h-6 w-72 max-w-full" />
            <TopicBoxes n={n} />
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** The month's plan, under its progress card (drawn by the page): a calendar or the topics by roadmap. */
export function MonthSkeleton({ view }: { view: "calendar" | "list" }) {
  if (view === "calendar") {
    return (
      <Loading className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {times(35, (i) => (
          <div key={i} className="min-h-[64px] space-y-1.5 rounded-xl border border-black/5 bg-white/90 p-1.5 sm:min-h-[112px] sm:p-2">
            <Skeleton className="h-4 w-5" />
            <Skeleton className="hidden h-4 w-full rounded sm:block" />
            {i % 3 === 0 ? <Skeleton className="hidden h-4 w-3/4 rounded sm:block" /> : null}
          </div>
        ))}
      </Loading>
    );
  }
  return (
    <Loading className="space-y-4">
      {[6, 3].map((n, s) => (
        <div key={s} className={`${card} space-y-3`}>
          <Skeleton className="h-5 w-56 max-w-full" />
          <TopicBoxes n={n} />
        </div>
      ))}
    </Loading>
  );
}

/** A heading over two columns of ticks: a week of the career plan. */
function TicksCard({ rows = 4 }: { rows?: number }) {
  return (
    <div className={card}>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-2 h-6 w-64 max-w-full" />
      <Skeleton className="mt-3 h-4 w-3/4" />
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {times(2, (c) => (
          <div key={c} className="space-y-2.5">
            <Skeleton className="h-3 w-20" />
            {times(rows, (i) => (
              <div key={i} className="flex items-center gap-2">
                <Skeleton className="h-4 w-4 shrink-0 rounded" />
                <Skeleton className={`h-4 ${unevenWidth(i + c)}`} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Vacancies: a title with its match, tags and a summary per card. */
export function JobsSkeleton() {
  return (
    <Loading className="space-y-3">
      {times(4, (i) => (
        <div key={i} className={card}>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className={`h-4 ${unevenWidth(i)}`} />
              <Skeleton className="h-3 w-1/3" />
            </div>
            <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
          </div>
          <ChipsSkeleton chips={3} className="mt-3" />
          <Skeleton className="mt-3 h-3 w-full" />
          <Skeleton className="mt-1.5 h-3 w-4/5" />
        </div>
      ))}
    </Loading>
  );
}

/** Career loads its document once for all its tabs, so the open tab decides the shape. */
export function CareerSkeleton({ pathname }: { pathname: string }) {
  const tab = pathname.split("/")[3] ?? "";
  if (tab === "jobs") return <JobsSkeleton />;
  if (tab === "applications") {
    return (
      <Loading className="space-y-5">
        <div className={card}>
          <Skeleton className="h-4 w-32" />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {times(5, (i) => (
              <Skeleton key={i} className="h-[60px] w-full rounded-xl" />
            ))}
          </div>
          <div className="-mx-4 mt-3">
            <ListRowsSkeleton rows={4} mark="h-2 w-2 rounded-full" />
          </div>
        </div>
        <ListCardSkeleton rows={6} mark={null} />
      </Loading>
    );
  }
  if (tab === "guide") {
    return (
      <Loading className="space-y-5">
        {times(3, (s) => (
          <div key={s} className={card}>
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="mt-2.5 h-4 w-4/5" />
            <div className="mt-3 grid gap-2 lg:grid-cols-2">
              {times(4, (i) => (
                <Skeleton key={i} className="h-20 w-full rounded-xl" />
              ))}
            </div>
          </div>
        ))}
      </Loading>
    );
  }
  if (tab === "plan") {
    return (
      <Loading className="space-y-5">
        <ListCardSkeleton rows={4} mark={null} />
        <Skeleton className="h-5 w-48" />
        <TicksCard />
        {times(4, (i) => (
          <div key={i} className={`${card} flex items-center gap-3`}>
            <Skeleton className="h-4 w-24 shrink-0" />
            <Skeleton className={`h-4 ${unevenWidth(i)}`} />
          </div>
        ))}
      </Loading>
    );
  }
  return (
    <Loading className="space-y-5">
      <TicksCard rows={5} />
      <ListCardSkeleton rows={2} mark={null} />
      <ListCardSkeleton rows={3} mark="h-5 w-14 rounded" />
    </Loading>
  );
}
