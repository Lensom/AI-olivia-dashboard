"use client";

/* Investing pages while they load, each in the shape of its own page. */

import { Loading, Skeleton, skeletonCard, StripSkeleton, times, unevenWidth } from "@/components/skeleton";

const card = `${skeletonCard} p-4 sm:p-5`;

/** A table of numbers: a name on the left, `columns` figures on the right. */
function NumbersTable({ rows, columns }: { rows: number; columns: number }) {
  return (
    <div className={`${skeletonCard} overflow-hidden`}>
      <div className="h-9 bg-sunken" />
      <div className="divide-y divide-black/5">
        {times(rows, (i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-3">
            <Skeleton className="h-4 w-14 shrink-0" />
            <div className="min-w-0 flex-1">
              <Skeleton className={`h-4 ${unevenWidth(i)}`} />
            </div>
            {times(columns, (c) => (
              <Skeleton key={c} className={`h-4 w-14 shrink-0 ${c ? "hidden sm:block" : ""} ${c > 3 ? "sm:hidden lg:block" : ""}`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The four figures at the top of Overview and Net worth. */
function Kpis() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {times(4, (i) => (
        <div key={i} className={`${card} space-y-2.5`}>
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-7 w-28 max-w-full" />
          <Skeleton className="h-3 w-24 max-w-full" />
        </div>
      ))}
    </div>
  );
}

function BarRows({ rows }: { rows: number }) {
  return (
    <div className="mt-4 space-y-3">
      {times(rows, (i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-3 w-12 shrink-0" />
          <div className="min-w-0 flex-1">
            <Skeleton className={`h-3 rounded-full ${unevenWidth(i)}`} />
          </div>
          <Skeleton className="h-3 w-12 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** Overview: figures, the map of holdings beside today's movers, then winners beside the allocation ring. */
export function DashboardSkeleton() {
  return (
    <Loading className="space-y-5">
      <Kpis />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className={`${card} lg:col-span-2`}>
          <Skeleton className="h-4 w-32" />
          <div className="mt-4 grid h-64 grid-cols-4 grid-rows-3 gap-1.5">
            <Skeleton className="col-span-2 row-span-2 h-full rounded-md" />
            {times(8, (i) => (
              <Skeleton key={i} className="h-full rounded-md" />
            ))}
          </div>
        </div>
        <div className={card}>
          <Skeleton className="h-4 w-32" />
          <BarRows rows={8} />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={card}>
          <Skeleton className="h-4 w-36" />
          <BarRows rows={7} />
        </div>
        <div className={card}>
          <Skeleton className="h-4 w-24" />
          <div className="mt-4 flex items-center gap-6">
            <Skeleton className="h-[180px] w-[180px] shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-3">
              {times(6, (i) => (
                <Skeleton key={i} className={`h-3 ${unevenWidth(i)}`} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </Loading>
  );
}

/** Portfolio: the wide table of holdings; on phones, a card per holding. */
export function HoldingsSkeleton() {
  return (
    <Loading>
      <div className="space-y-2 sm:hidden">
        {times(6, (i) => (
          <div key={i} className={`${skeletonCard} flex items-center justify-between gap-3 p-4`}>
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-16" />
              <Skeleton className={`h-3 ${unevenWidth(i)}`} />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="ml-auto h-3 w-12" />
            </div>
          </div>
        ))}
      </div>
      <div className="hidden sm:block">
        <NumbersTable rows={10} columns={8} />
      </div>
    </Loading>
  );
}

/** Crypto: three figures, the coins, the split bars and the log of buys. */
export function CryptoSkeleton() {
  return (
    <Loading className="space-y-5">
      <StripSkeleton />
      <NumbersTable rows={2} columns={5} />
      <div className={card}>
        <Skeleton className="h-4 w-32" />
        <BarRows rows={2} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-5 w-16" />
        <Skeleton className="h-7 w-44 rounded-full" />
      </div>
      <NumbersTable rows={6} columns={4} />
    </Loading>
  );
}

/** Net worth, with its title: nothing of the page is drawn before the document arrives. */
export function NetWorthSkeleton() {
  return (
    <Loading className="space-y-5">
      <div className="space-y-2.5">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <Kpis />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <NumbersTable rows={8} columns={2} />
        <div className="space-y-4">
          <div className={card}>
            <Skeleton className="h-4 w-24" />
            <BarRows rows={3} />
          </div>
          <div className={card}>
            <Skeleton className="h-4 w-20" />
            <BarRows rows={3} />
          </div>
        </div>
      </div>
      <div className={card}>
        <Skeleton className="h-4 w-20" />
        <Skeleton className="mt-4 h-56 w-full rounded-xl" />
      </div>
    </Loading>
  );
}
