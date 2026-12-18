/**
 * Holdings' numbers: what one row adds up to (P&L, today's move, drift from its target), the table's totals, and
 * which rows show in which order. Plain functions, shared by the table, the phone cards and the details panel.
 */

import { formatUsd, parsePercent, parseUsd } from "@/features/investing/format";
import type { InvestingHolding } from "@/features/investing/types";

export function parseDayChangePct(s: string | undefined): number {
  const raw = String(s ?? "").trim();
  if (!raw || raw === "—") return NaN;
  const n = Number.parseFloat(raw.replace(/%/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

/** A row without a quote sorts last. */
export function sortableDayChange(s: string | undefined): number {
  const n = parseDayChangePct(s);
  return Number.isFinite(n) ? n : -1e9;
}

export function dayChangeCellClass(s: string | undefined): string {
  const n = parseDayChangePct(s);
  if (!Number.isFinite(n)) return "text-muted";
  if (n > 0) return "text-emerald-700";
  if (n < 0) return "text-rose-700";
  return "text-muted";
}

export function toneClass(n: number): string {
  if (n > 0) return "text-emerald-700";
  if (n < 0) return "text-rose-700";
  return "text-muted";
}

export function signedUsd(n: number): string {
  return `${n > 0 ? "+" : ""}${formatUsd(n)}`;
}

export function signedPct(n: number, digits = 1): string {
  return `${n > 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

export function importErrorMessage(err: unknown): string {
  const raw = (err as { message?: string })?.message ?? "Unknown error";
  try {
    const detail = (JSON.parse(raw) as { detail?: unknown }).detail;
    if (typeof detail === "string") return detail;
  } catch {
    // Not a FastAPI JSON error body.
  }
  return raw;
}

/** Numbers derived from a holding row, shared by cells, the detail panel and filters. */
export function rowStats(h: InvestingHolding, totalValue: number) {
  const value = parseUsd(h.marketValue);
  const avg = parseUsd(h.avgBuyPrice);
  const price = parseUsd(h.marketPrice);
  const cost = h.shares * avg;
  const pnl = value - cost;
  const dayPct = parseDayChangePct(h.dayChangePercent);
  const target = parsePercent(h.targetWeight);
  const weight = parsePercent(h.currentWeight);
  const targetValue = (totalValue * target) / 100;
  return {
    value,
    cost,
    pnl,
    pnlPct: cost > 0 ? (pnl / cost) * 100 : 0,
    // value = prev × (1 + d) → today's move in $
    dayUsd: Number.isFinite(dayPct) ? value - value / (1 + dayPct / 100) : null,
    priceVsAvgPct: avg > 0 ? ((price - avg) / avg) * 100 : 0,
    target,
    drift: weight - target,
    rebalanceUsd: target > 0 ? targetValue - value : 0,
    rebalanceShares: target > 0 && price > 0 ? (targetValue - value) / price : 0,
  };
}
export type RowStats = ReturnType<typeof rowStats>;

/** The footer: value, cost and P&L of all rows, target and weight sums, and today's move of the quoted ones. */
export function holdingTotals(holdings: InvestingHolding[]) {
  const totalValue = holdings.reduce((a, h) => a + parseUsd(h.marketValue), 0);
  const totalCost = holdings.reduce((a, h) => a + h.shares * parseUsd(h.avgBuyPrice), 0);
  const totalTarget = holdings.reduce((a, h) => a + parsePercent(h.targetWeight), 0);
  const totalCurrent = holdings.reduce((a, h) => a + parsePercent(h.currentWeight), 0);
  const quoted = holdings.filter((h) => Number.isFinite(parseDayChangePct(h.dayChangePercent)));
  const dayUsd = quoted.reduce((a, h) => a + (rowStats(h, totalValue).dayUsd ?? 0), 0);
  return {
    totalValue,
    totalCost,
    totalPnl: totalValue - totalCost,
    totalPnlPct: totalCost > 0 ? ((totalValue - totalCost) / totalCost) * 100 : 0,
    totalTarget,
    totalCurrent,
    dayUsd,
    dayPct: totalValue - dayUsd > 0 ? (dayUsd / (totalValue - dayUsd)) * 100 : 0,
    hasQuotes: quoted.length > 0,
  };
}
export type HoldingTotals = ReturnType<typeof holdingTotals>;

export type SortKey =
  | "ticker"
  | "targetWeight"
  | "currentWeight"
  | "shares"
  | "avgBuyPrice"
  | "marketPrice"
  | "dayChangePercent"
  | "marketValue"
  | "pnl";

export type RowFilter = "all" | "winners" | "losers" | "offTarget";

export const FILTERS: { key: RowFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "winners", label: "Winners" },
  { key: "losers", label: "Losers" },
  { key: "offTarget", label: "Off target" },
];

const offTarget = (s: RowStats) => s.target > 0 && Math.abs(s.drift) >= 1;

/** How many rows each filter chip would leave. */
export function filterCounts(stats: Iterable<RowStats>): Record<RowFilter, number> {
  const all = [...stats];
  return {
    all: all.length,
    winners: all.filter((s) => s.pnl > 0).length,
    losers: all.filter((s) => s.pnl < 0).length,
    offTarget: all.filter(offTarget).length,
  };
}

export type ViewOptions = { edit: boolean; search: string; filter: RowFilter; sortBy: SortKey; sortDir: "asc" | "desc" };

/** The rows to show, in order. Search and filters only apply in View mode, so a freshly added row is never hidden
 * while editing. */
export function visibleHoldings(holdings: InvestingHolding[], stats: Map<string, RowStats>, o: ViewOptions): InvestingHolding[] {
  const factor = o.sortDir === "asc" ? 1 : -1;
  const q = o.search.trim().toLowerCase();
  const visible = o.edit
    ? holdings
    : holdings.filter((h) => {
        const s = stats.get(h.id)!;
        if (q && ![h.ticker, h.name, h.industry].some((v) => (v ?? "").toLowerCase().includes(q))) return false;
        if (o.filter === "winners") return s.pnl > 0;
        if (o.filter === "losers") return s.pnl < 0;
        if (o.filter === "offTarget") return offTarget(s);
        return true;
      });
  const num = (x: number, y: number) => (x - y) * factor;
  const key = (h: InvestingHolding): number => {
    switch (o.sortBy) {
      case "targetWeight":
        return parsePercent(h.targetWeight);
      case "currentWeight":
        return parsePercent(h.currentWeight);
      case "shares":
        return h.shares;
      case "avgBuyPrice":
        return parseUsd(h.avgBuyPrice);
      case "marketPrice":
        return parseUsd(h.marketPrice);
      case "dayChangePercent":
        return sortableDayChange(h.dayChangePercent);
      case "marketValue":
        return parseUsd(h.marketValue);
      case "pnl":
        return parseUsd(h.pnl);
      default:
        return 0;
    }
  };
  return [...visible].sort((a, b) => (o.sortBy === "ticker" ? a.ticker.localeCompare(b.ticker) * factor : num(key(a), key(b))));
}
