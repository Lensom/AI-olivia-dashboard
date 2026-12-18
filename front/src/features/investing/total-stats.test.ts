/* Net worth on the Total page: each account in dollars, the sums by category, and the monthly history. */

import { describe, expect, it } from "vitest";
import { accountUsd, comparisonMonths, recordableMonths, totalSums, yearEndRows, type TotalAccount } from "@/features/investing/total-stats";

const account = (a: Partial<TotalAccount>): TotalAccount => ({ id: "x", name: "x", category: "savings", amount: "0", currency: "USD", source: "manual", ...a });
const live = { stocks: 12_000, crypto: 3_000 };
const rates: Record<string, number> = { USD: 1, EUR: 1.1, UAH: 0.025 };
const rateFor = (c: string) => rates[c] ?? null;

describe("an account in dollars", () => {
  it("takes the app's live value for stocks and crypto, whatever was typed", () => {
    expect(accountUsd(account({ source: "stocks", amount: "5" }), live, rateFor)).toEqual({ usd: 12_000, live: true, missingRate: false });
    expect(accountUsd(account({ source: "crypto" }), live, rateFor).usd).toBe(3_000);
  });

  it("converts a typed amount at its currency's rate", () => {
    expect(accountUsd(account({ amount: "1 000", currency: "EUR" }), live, rateFor).usd).toBeCloseTo(1_100);
    expect(accountUsd(account({ amount: "40000,5", currency: "UAH" }), live, rateFor).usd).toBeCloseTo(1_000.0125);
  });

  it("counts as zero, flagged, when there is no rate for the currency", () => {
    expect(accountUsd(account({ amount: "500", currency: "RON" }), live, rateFor)).toEqual({ usd: 0, live: false, missingRate: true });
  });
});

describe("net worth", () => {
  it("is the assets plus what you are owed, minus what you owe", () => {
    const s = totalSums([
      { category: "stocks", usd: 10_000 },
      { category: "savings", usd: 4_000 },
      { category: "savings", usd: 1_000 },
      { category: "crypto", usd: 2_000 },
      { category: "owed_to_me", usd: 500 },
      { category: "i_owe", usd: 1_500 },
    ]);
    expect(s.by.savings).toBe(5_000);
    expect(s.assets).toBe(17_000);
    expect(s.net).toBe(16_000);
  });

  it("is zero with no accounts", () => {
    expect(totalSums([])).toEqual({ by: { stocks: 0, savings: 0, crypto: 0, owed_to_me: 0, i_owe: 0 }, assets: 0, net: 0 });
  });
});

const month = (m: string, total_usd: number) => ({ month: m, total_usd });

describe("recording a month", () => {
  it("offers only this month when last month is recorded", () => {
    expect(recordableMonths([month("2026-11", 1)], "2026-12")).toEqual(["2026-12"]);
  });

  it("offers months skipped since the last recorded one, at most three back, oldest first", () => {
    expect(recordableMonths([month("2026-08", 1)], "2026-12")).toEqual(["2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(recordableMonths([month("2025-01", 1)], "2026-02")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });

  it("offers the last three months on a first visit", () => {
    expect(recordableMonths([], "2027-01")).toEqual(["2026-10", "2026-11", "2026-12", "2027-01"]);
  });
});

describe("history", () => {
  const months = [month("2025-06", 800), month("2025-12", 1_000), month("2026-06", 1_100), month("2026-11", 1_300), month("2026-12", 1_350)];

  it("compares today with last month, last December and a year ago", () => {
    const c = comparisonMonths(months, "2026-12");
    expect([c.last?.month, c.lastDec?.month, c.yearAgo?.month]).toEqual(["2026-11", "2025-12", "2025-12"]);
  });

  it("has nothing to compare with before the first month", () => {
    expect(comparisonMonths([], "2026-12")).toEqual({ last: null, lastDec: null, yearAgo: null });
  });

  it("takes each year's last month and its change from the year before", () => {
    const rows = yearEndRows(months);
    expect(rows.map((r) => [r.year, r.m.total_usd, r.change])).toEqual([
      ["2025", 1_000, null],
      ["2026", 1_350, 350],
    ]);
    expect(rows[1]!.changePct).toBeCloseTo(35);
  });
});
