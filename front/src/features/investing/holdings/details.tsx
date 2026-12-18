"use client";

import { formatPercent, formatUsd, parsePercent, parseUsd } from "@/features/investing/format";
import { signedPct, toneClass, type RowStats } from "@/features/investing/holdings/stats";
import type { InvestingHolding } from "@/features/investing/types";
import { useT } from "@/lib/i18n";

/** Cost, price vs avg, weight vs target, industry and links: shown under a row (table) or a card (phones). */
export function HoldingDetails({ h, s }: { h: InvestingHolding; s: RowStats }) {
  const tr = useT();
  return (
    <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-5">
      <div>
        <p className="text-[11px] text-subtle">{tr("Cost basis")}</p>
        <p className="font-semibold text-ink">{formatUsd(s.cost)}</p>
        <p className="text-[11px] text-subtle">
          {h.shares} × {formatUsd(parseUsd(h.avgBuyPrice))}
        </p>
      </div>
      <div>
        <p className="text-[11px] text-subtle">{tr("Price vs avg buy")}</p>
        <p className={`font-semibold ${toneClass(s.priceVsAvgPct)}`}>
          {signedPct(s.priceVsAvgPct)}
        </p>
        <p className="text-[11px] text-subtle">
          {tr("{v} now", { v: formatUsd(parseUsd(h.marketPrice)) })}
        </p>
      </div>
      <div>
        <p className="text-[11px] text-subtle">{tr("Weight vs target")}</p>
        <p className="font-semibold text-ink">
          {formatPercent(parsePercent(h.currentWeight))}{" "}
          <span className="font-normal text-subtle">
            / {s.target > 0 ? formatPercent(s.target) : tr("no target")}
          </span>
        </p>
        <p className="text-[11px]">
          {s.target <= 0 ? (
            <span className="text-subtle">{tr("Set a target in Edit")}</span>
          ) : Math.abs(s.drift) < 1 ? (
            <span className="text-subtle">{tr("On target — hold")}</span>
          ) : s.rebalanceUsd > 0 ? (
            <span className="text-emerald-700">
              {tr("Buy {v}", { v: formatUsd(s.rebalanceUsd) })} ≈ {s.rebalanceShares.toFixed(1)} {tr("sh")}
            </span>
          ) : (
            <span className="text-rose-700">
              {tr("Trim {v}", { v: formatUsd(-s.rebalanceUsd) })} ≈ {(-s.rebalanceShares).toFixed(1)} {tr("sh")}
            </span>
          )}
        </p>
      </div>
      <div>
        <p className="text-[11px] text-subtle">{tr("Industry")}</p>
        <p className="text-ink">
          {h.industry && h.industry !== "—" ? h.industry : tr("Unclassified")}
        </p>
      </div>
      <div>
        <p className="text-[11px] text-subtle">{tr("Research")}</p>
        <p className="flex gap-3">
          <a
            href={`https://finance.yahoo.com/quote/${encodeURIComponent(h.ticker)}`}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-ink-2 underline decoration-black/20 underline-offset-2 hover:text-ink"
          >
            Yahoo ↗
          </a>
          <a
            href={`https://finviz.com/quote.ashx?t=${encodeURIComponent(h.ticker)}`}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-ink-2 underline decoration-black/20 underline-offset-2 hover:text-ink"
          >
            Finviz ↗
          </a>
        </p>
      </div>
    </div>
  );
}
