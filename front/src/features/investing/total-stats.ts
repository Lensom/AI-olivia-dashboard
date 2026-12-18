import { parseCryptoAmount } from "@/features/investing/crypto-format";

/** Mirrors TotalAccount in back/app/investing/schemas.py. */
export type TotalCategory = "stocks" | "savings" | "crypto" | "owed_to_me" | "i_owe";
export type TotalSource = "manual" | "stocks" | "crypto";
export type TotalAccount = {
  id: string;
  name: string;
  category: TotalCategory;
  amount: string;
  currency: string;
  source: TotalSource;
};

export type LiveValues = { stocks: number; crypto: number };

/** USD value of one account: live sources use the app's values, typed ones convert at `rateFor` (null = no rate). */
export function accountUsd(
  a: TotalAccount,
  live: LiveValues,
  rateFor: (currency: string) => number | null,
): { usd: number; live: boolean; missingRate: boolean } {
  if (a.source === "stocks") return { usd: live.stocks, live: true, missingRate: false };
  if (a.source === "crypto") return { usd: live.crypto, live: true, missingRate: false };
  const rate = rateFor(a.currency);
  return { usd: rate != null ? parseCryptoAmount(a.amount) * rate : 0, live: false, missingRate: rate == null };
}

export type TotalSums = { by: Record<TotalCategory, number>; assets: number; net: number };

/** Per-category sums; net worth = stocks + savings + crypto + owed to me − I owe. */
export function totalSums(rows: { category: TotalCategory; usd: number }[]): TotalSums {
  const by: Record<TotalCategory, number> = { stocks: 0, savings: 0, crypto: 0, owed_to_me: 0, i_owe: 0 };
  for (const r of rows) by[r.category] += r.usd;
  const assets = by.stocks + by.savings + by.crypto;
  return { by, assets, net: assets + by.owed_to_me - by.i_owe };
}

/** A recorded month: "YYYY-MM" and that month's net worth. */
type Recorded = { month: string; total_usd: number };

const shiftMonth = (ym: string, by: number) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1 + by, 1)).toISOString().slice(0, 7);
};

/**
 * Months you can record: this one, plus any skipped since the last recorded month (up to 3 back), so a month
 * missed or deleted after it ended can still be recorded. `months` sorted by month.
 */
export function recordableMonths(months: readonly Recorded[], nowMonth: string): string[] {
  const lastRecorded = months.filter((m) => m.month && m.month < nowMonth).at(-1)?.month ?? null;
  const out: string[] = [];
  for (let i = 3; i >= 1; i--) {
    const ym = shiftMonth(nowMonth, -i);
    if ((!lastRecorded || ym > lastRecorded) && !months.some((m) => m.month === ym)) out.push(ym);
  }
  return [...out, nowMonth];
}

/** What the headline compares today with: the last month before this one, last December and a year ago. */
export function comparisonMonths<M extends Recorded>(months: readonly M[], nowMonth: string) {
  const lastYear = Number(nowMonth.slice(0, 4)) - 1;
  return {
    last: months.filter((m) => m.month < nowMonth).at(-1) ?? null,
    lastDec: months.filter((m) => m.month <= `${lastYear}-12`).at(-1) ?? null,
    yearAgo: months.filter((m) => m.month <= `${lastYear}-${nowMonth.slice(5)}`).at(-1) ?? null,
  };
}

/** Each year's last recorded month, with the change from the year before. `months` sorted by month. */
export function yearEndRows<M extends Recorded>(months: readonly M[]) {
  const byYear = new Map<string, M>();
  for (const m of months) byYear.set(m.month.slice(0, 4), m); // last month of each year wins
  const list = [...byYear.entries()].map(([year, m]) => ({ year, m }));
  return list.map((row, i) => {
    const prev = list[i - 1]?.m.total_usd;
    return { ...row, change: prev != null ? row.m.total_usd - prev : null, changePct: prev ? ((row.m.total_usd - prev) / prev) * 100 : null };
  });
}
