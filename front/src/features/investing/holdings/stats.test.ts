/* Holdings' numbers: one row's P&L, today's move and rebalance, the totals, and which rows show in which order. */

import { describe, expect, it } from "vitest";
import { filterCounts, holdingTotals, rowStats, visibleHoldings, type ViewOptions } from "@/features/investing/holdings/stats";
import type { InvestingHolding } from "@/features/investing/types";

const holding = (h: Partial<InvestingHolding>): InvestingHolding =>
  ({
    id: h.ticker ?? "x",
    ticker: "X",
    name: "",
    industry: "",
    shares: 0,
    avgBuyPrice: "$0.00",
    marketPrice: "$0.00",
    marketValue: "$0.00",
    targetWeight: "0%",
    currentWeight: "0%",
    pnl: "$0.00",
    trend: "up",
    ...h,
  }) satisfies InvestingHolding;

// 10 shares bought at $100, now $110 and up 10% today; 60% of the portfolio against a 50% target.
const aapl = holding({ ticker: "AAPL", name: "Apple", industry: "Tech", shares: 10, avgBuyPrice: "$100.00", marketPrice: "$110.00", marketValue: "$1,100.00", dayChangePercent: "10%", targetWeight: "50%", currentWeight: "60%", pnl: "$100.00" });
// Down, no quote today, on target.
const ko = holding({ ticker: "KO", name: "Coca-Cola", industry: "Staples", shares: 20, avgBuyPrice: "$40.00", marketPrice: "$36.67", marketValue: "$733.33", dayChangePercent: "—", targetWeight: "40%", currentWeight: "40%", pnl: "-$66.67" });

describe("one row", () => {
  const s = rowStats(aapl, 1_833.33);

  it("has its cost, P&L and the price against the average buy", () => {
    expect(s.cost).toBe(1_000);
    expect(s.pnl).toBe(100);
    expect(s.pnlPct).toBeCloseTo(10);
    expect(s.priceVsAvgPct).toBeCloseTo(10);
  });

  it("works out today's move in dollars from the day's percentage", () => {
    expect(s.dayUsd).toBeCloseTo(100); // 1,100 now = 1,000 yesterday × 1.10
    expect(rowStats(ko, 1_833.33).dayUsd).toBeNull();
  });

  it("says how much to trim to get back to its target", () => {
    expect(s.drift).toBeCloseTo(10);
    expect(s.rebalanceUsd).toBeCloseTo(916.67 - 1_100, 1);
    expect(s.rebalanceShares).toBeCloseTo((916.67 - 1_100) / 110, 2);
  });
});

describe("the totals", () => {
  it("add up value, cost and P&L, and today's move only from quoted rows", () => {
    const t = holdingTotals([aapl, ko]);
    expect(t.totalValue).toBeCloseTo(1_833.33);
    expect(t.totalCost).toBe(1_800);
    expect(t.totalPnl).toBeCloseTo(33.33);
    expect(t.totalTarget).toBe(90);
    expect(t.dayUsd).toBeCloseTo(100);
    expect(t.hasQuotes).toBe(true);
  });

  it("have no quotes and no division by zero when empty", () => {
    const t = holdingTotals([]);
    expect([t.totalPnlPct, t.dayPct, t.hasQuotes]).toEqual([0, 0, false]);
  });
});

describe("which rows show", () => {
  const rows = [ko, aapl];
  const stats = new Map(rows.map((h) => [h.id, rowStats(h, 1_833.33)]));
  const view: ViewOptions = { edit: false, search: "", filter: "all", sortBy: "ticker", sortDir: "asc" };
  const tickers = (o: Partial<ViewOptions>) => visibleHoldings(rows, stats, { ...view, ...o }).map((h) => h.ticker);

  it("sorts by ticker, and the other way round", () => {
    expect(tickers({})).toEqual(["AAPL", "KO"]);
    expect(tickers({ sortDir: "desc" })).toEqual(["KO", "AAPL"]);
  });

  it("sorts by a number column, a row without a quote last", () => {
    expect(tickers({ sortBy: "marketValue" })).toEqual(["KO", "AAPL"]);
    expect(tickers({ sortBy: "dayChangePercent", sortDir: "desc" })).toEqual(["AAPL", "KO"]);
  });

  it("searches ticker, name and industry, and filters winners, losers and off target", () => {
    expect(tickers({ search: "staples" })).toEqual(["KO"]);
    expect(tickers({ filter: "winners" })).toEqual(["AAPL"]);
    expect(tickers({ filter: "losers" })).toEqual(["KO"]);
    expect(tickers({ filter: "offTarget" })).toEqual(["AAPL"]);
    expect(filterCounts(stats.values())).toEqual({ all: 2, winners: 1, losers: 1, offTarget: 1 });
  });

  it("never hides a row while editing", () => {
    expect(tickers({ edit: true, search: "nothing matches", filter: "winners" })).toEqual(["AAPL", "KO"]);
  });
});
