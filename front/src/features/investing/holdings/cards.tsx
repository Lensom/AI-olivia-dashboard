"use client";

import Link from "next/link";
import { formatPercent, formatUsd, parsePercent, parseUsd } from "@/features/investing/format";
import { HoldingDetails } from "@/features/investing/holdings/details";
import { dayChangeCellClass, signedPct, signedUsd, toneClass, type HoldingTotals, type RowStats } from "@/features/investing/holdings/stats";
import { stockHref } from "@/features/investing/stock/data";
import type { InvestingHolding } from "@/features/investing/types";
import { useT } from "@/lib/i18n";

/** Phones, View mode: one card per holding; tap it for the details. */
export function HoldingCards({
  holdings,
  sortedHoldings,
  statsById,
  totals,
  isFiltered,
  expanded,
  onToggle,
}: {
  holdings: InvestingHolding[];
  sortedHoldings: InvestingHolding[];
  statsById: Map<string, RowStats>;
  totals: HoldingTotals;
  isFiltered: boolean;
  expanded: Record<string, boolean>;
  onToggle: (id: string) => void;
}) {
  const tr = useT();
  return (
    <ul className="space-y-2 sm:hidden">
      {sortedHoldings.length === 0 ? (
        <li className="rounded-2xl border border-dashed border-black/10 px-4 py-6 text-center text-sm text-subtle">
          {holdings.length === 0
            ? tr("No holdings yet — Add row in Edit mode, or Import XLSX.")
            : tr("No holdings match this search or filter.")}
        </li>
      ) : null}
      {sortedHoldings.map((h) => {
        const s = statsById.get(h.id)!;
        const open = !!expanded[h.id];
        return (
          <li key={h.id} className="rounded-2xl border border-black/5 bg-white/90 shadow-lift">
            <div className="flex items-start justify-between gap-3 px-4 pt-3">
              <Link href={stockHref(h.ticker)} className="min-w-0">
                <span className="block text-sm font-semibold text-ink underline decoration-black/20 underline-offset-2">{h.ticker}</span>
                <span className="block truncate text-xs text-subtle">{h.name}</span>
              </Link>
              <span className="shrink-0 text-right tabular-nums">
                <span className="block text-sm font-semibold text-ink">{formatUsd(parseUsd(h.marketValue))}</span>
                <span className={`block text-xs font-medium ${dayChangeCellClass(h.dayChangePercent)}`}>
                  {h.dayChangePercent ?? "—"}
                  {s.dayUsd != null ? <span className="font-normal text-subtle"> · {signedUsd(s.dayUsd)}</span> : null}
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => onToggle(h.id)}
              aria-expanded={open}
              className="block w-full px-4 pb-3 pt-2.5 text-left"
            >
              <span className="grid grid-cols-3 gap-2 border-t border-black/5 pt-2 text-[11px] tabular-nums">
                <span>
                  <span className="block text-subtle">{tr("Weight")}</span>
                  <span className="font-medium text-ink-soft">{formatPercent(parsePercent(h.currentWeight))}</span>
                  {s.target > 0 ? <span className="text-subtle"> / {formatPercent(s.target)}</span> : null}
                </span>
                <span>
                  <span className="block text-subtle">{tr("Shares")}</span>
                  <span className="font-medium text-ink-soft">{h.shares}</span>
                  <span className="text-subtle"> × {formatUsd(parseUsd(h.avgBuyPrice))}</span>
                </span>
                <span className="text-right">
                  <span className="block text-subtle">{tr("P&L")}</span>
                  <span className={`font-semibold ${toneClass(s.pnl)}`}>{signedUsd(s.pnl)}</span>
                  <span className={`block ${toneClass(s.pnlPct)}`}>{signedPct(s.pnlPct)}</span>
                </span>
              </span>
            </button>
            {open ? <div className="border-t border-black/5 px-4 py-3 text-sm"><HoldingDetails h={h} s={s} /></div> : null}
          </li>
        );
      })}
      {holdings.length > 0 && !isFiltered ? (
        <li className="flex items-baseline justify-between gap-3 rounded-2xl bg-sunken px-4 py-3 text-sm tabular-nums">
          <span>
            <span className="font-semibold text-ink">{tr("Total")}</span>
            <span className="block text-[11px] text-muted">
              {tr("{n} positions · cost {v}", { n: holdings.length, v: formatUsd(totals.totalCost) })}
            </span>
          </span>
          <span className="text-right">
            <span className="block font-semibold text-ink">{formatUsd(totals.totalValue)}</span>
            {totals.hasQuotes ? (
              <span className={`block text-[11px] ${toneClass(totals.dayUsd)}`}>
                {signedUsd(totals.dayUsd)} ({signedPct(totals.dayPct, 2)})
              </span>
            ) : null}
          </span>
        </li>
      ) : null}
    </ul>
  );
}
