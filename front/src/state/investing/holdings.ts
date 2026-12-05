/** Pure helpers for holdings: a new empty row, P&L and weights, and applying live prices. No React, no API. */

import type { InvestingHolding } from "@/features/investing/types";
import { formatUsd, parseUsd } from "@/features/investing/format";

/** Name not set by the user: empty, the default, or just the ticker (e.g. after an import). */
export function isPlaceholderName(h: InvestingHolding): boolean {
  const n = (h.name ?? "").trim();
  return !n || n.toUpperCase() === h.ticker.trim().toUpperCase() || n === "New holding";
}

export function isPlaceholderIndustry(h: InvestingHolding): boolean {
  const i = (h.industry ?? "").trim();
  return !i || i === "—";
}

export function createEmptyHolding(): InvestingHolding {
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`;
  return {
    id,
    ticker: "NEW",
    name: "New holding",
    industry: "—",
    targetWeight: "0.0%",
    currentWeight: "0.0%",
    shares: 0,
    avgBuyPrice: "$0.00",
    marketPrice: "$0.00",
    dayChangePercent: "—",
    marketValue: "$0.00",
    pnl: "$0.00",
    trend: "up",
  };
}

export function computePnl(h: InvestingHolding): string {
  const cost = (h.shares ?? 0) * parseUsd(h.avgBuyPrice ?? "$0");
  const value = parseUsd(h.marketValue ?? "$0");
  const pnl = value - cost;
  const formatted = formatUsd(pnl);
  return pnl > 0 ? `+${formatted}` : formatted;
}

export function normalizeHoldings(rows: InvestingHolding[]): InvestingHolding[] {
  const totalValue = rows.reduce((sum, row) => sum + parseUsd(row.marketValue ?? "$0"), 0);
  return rows.map((row) => {
    const value = parseUsd(row.marketValue ?? "$0");
    const currentWeight = totalValue > 0 ? `${((value / totalValue) * 100).toFixed(1)}%` : "0.0%";
    const base: InvestingHolding = { ...row, currentWeight };
    return { ...base, pnl: computePnl(base) };
  });
}

export function applyMarketPrices(
  rows: InvestingHolding[],
  prices: Record<string, number>,
  dayChangeByTicker?: Record<string, number>,
): InvestingHolding[] {
  const updated = rows.map((row) => {
    const ticker = (row.ticker ?? "").trim().toUpperCase();
    let next: InvestingHolding = { ...row };
    const market = prices[ticker];
    if (typeof market === "number" && Number.isFinite(market)) {
      const shares = Number(row.shares ?? 0) || 0;
      next = {
        ...next,
        marketPrice: formatUsd(market),
        marketValue: formatUsd(market * shares),
      };
    }
    if (dayChangeByTicker !== undefined) {
      const d = dayChangeByTicker[ticker];
      next = {
        ...next,
        dayChangePercent:
          typeof d === "number" && Number.isFinite(d) ? `${d > 0 ? "+" : ""}${d.toFixed(2)}%` : "—",
      };
    }
    return next;
  });
  return normalizeHoldings(updated);
}

export const newActivityId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`);
