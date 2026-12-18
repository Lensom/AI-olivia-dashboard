"use client";

import Link from "next/link";
import { Fragment } from "react";
import { inlineIcon, SortIcon } from "@/components/layout/icons";
import { formatPercent, formatUsd, parsePercent, parseUsd } from "@/features/investing/format";
import { HoldingDetails } from "@/features/investing/holdings/details";
import {
  dayChangeCellClass,
  signedPct,
  signedUsd,
  toneClass,
  type HoldingTotals,
  type RowStats,
  type SortKey,
} from "@/features/investing/holdings/stats";
import { stockHref } from "@/features/investing/stock/data";
import type { InvestingHolding } from "@/features/investing/types";
import { investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { useT } from "@/lib/i18n";

const inputBase =
  "w-full rounded-lg border border-black/10 bg-white/90 px-2 py-1 text-sm text-ink-soft outline-none placeholder:text-faint focus:border-black/20 focus:bg-white";

type Sort = { by: SortKey; dir: "asc" | "desc" };

/** A column head that sorts by its column; a second click turns the order around. */
function SortTh({ k, label, width, sort, onSort }: { k: SortKey; label: string; width: string; sort: Sort; onSort: (k: SortKey) => void }) {
  const tr = useT();
  return (
    <th className={`${width} px-2 py-2 font-medium`}>
      <button type="button" onClick={() => onSort(k)} className="inline-flex items-center gap-1">
        {tr(label)}{" "}
        <span>{sort.by !== k ? <SortIcon className={`${inlineIcon} opacity-50`} /> : sort.dir === "asc" ? "↑" : "↓"}</span>
      </button>
    </th>
  );
}

/** The holdings table: always on wider screens; on phones only in Edit mode, where its rows stack into cards. */
export function HoldingsTable({
  mode,
  holdings,
  sortedHoldings,
  statsById,
  totals,
  isFiltered,
  fromBroker,
  expanded,
  onToggle,
  sort,
  onSort,
  updateHolding,
  deleteHolding,
}: {
  mode: "view" | "edit";
  holdings: InvestingHolding[];
  sortedHoldings: InvestingHolding[];
  statsById: Map<string, RowStats>;
  totals: HoldingTotals;
  isFiltered: boolean;
  fromBroker: boolean;
  expanded: Record<string, boolean>;
  onToggle: (id: string) => void;
  sort: Sort;
  onSort: (k: SortKey) => void;
  updateHolding: (id: string, patch: Partial<InvestingHolding>) => void;
  deleteHolding: (id: string) => void;
}) {
  const tr = useT();
  return (
  <div
    className={`${mode === "view" ? "hidden sm:block" : "max-sm:border-0 max-sm:bg-transparent max-sm:shadow-none"} overflow-hidden rounded-2xl border border-black/5 bg-white/90 shadow-card`}
  >
    <div className="overflow-x-auto">
      <table className="stack-table w-full min-w-[1080px] table-fixed border-collapse text-left tabular-nums">
        <thead className="sticky top-0 z-10 bg-sunken text-xs text-subtle">
          <tr>
            <th className="w-[52px] px-2 py-2 font-medium" />
            <SortTh k="ticker" label="Ticker" width="w-[88px]" sort={sort} onSort={onSort} />
            <th className="w-[180px] px-2 py-2 text-left font-medium">{tr("Name")}</th>
            <SortTh k="targetWeight" label="Target" width="w-[80px]" sort={sort} onSort={onSort} />
            <SortTh k="currentWeight" label="Current" width="w-[84px]" sort={sort} onSort={onSort} />
            <SortTh k="shares" label="Shares" width="w-[62px]" sort={sort} onSort={onSort} />
            <SortTh k="avgBuyPrice" label="Avg buy" width="w-[90px]" sort={sort} onSort={onSort} />
            <SortTh k="marketPrice" label="Market" width="w-[90px]" sort={sort} onSort={onSort} />
            <SortTh k="dayChangePercent" label="Day" width="w-[86px]" sort={sort} onSort={onSort} />
            <SortTh k="marketValue" label="Value" width="w-[100px]" sort={sort} onSort={onSort} />
            <SortTh k="pnl" label="P&L" width="w-[116px]" sort={sort} onSort={onSort} />
            {mode === "edit" ? <th className="w-[88px] px-2 py-2 font-medium">{tr("Actions")}</th> : null}
          </tr>
        </thead>
        <tbody>
          {sortedHoldings.length === 0 ? (
            <tr>
              <td colSpan={mode === "edit" ? 12 : 11} className="px-4 py-8 text-center text-sm text-subtle">
                {holdings.length === 0
                  ? tr("No holdings yet — Add row in Edit mode, or Import XLSX.")
                  : tr("No holdings match this search or filter.")}
              </td>
            </tr>
          ) : null}
          {sortedHoldings.map((h) => {
            const s = statsById.get(h.id)!;
            return (
              <Fragment key={h.id}>
                <tr
                  className="border-t border-black/5 align-top transition hover:bg-surface"
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest("input,button,a")) return;
                    onToggle(h.id);
                  }}
                >
                  {mode === "edit" ? (
                    <>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => onToggle(h.id)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-black/10 text-sm font-semibold text-muted hover:bg-sunken"
                        >
                          {expanded[h.id] ? "−" : "+"}
                        </button>
                      </td>
                      <td className="stack-title px-2 py-2">
                        <input
                          value={h.ticker}
                          onChange={(e) => updateHolding(h.id, { ticker: e.target.value.toUpperCase() })}
                          className={`${inputBase} font-semibold`}
                          placeholder="AAPL"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          value={h.name}
                          onChange={(e) => updateHolding(h.id, { name: e.target.value })}
                          className={inputBase}
                          placeholder={tr("Company name")}
                        />
                      </td>
                      <td className="px-2 py-2 text-left">
                        <input
                          value={h.targetWeight}
                          onChange={(e) => updateHolding(h.id, { targetWeight: e.target.value })}
                          onBlur={() =>
                            updateHolding(h.id, {
                              targetWeight: formatPercent(parsePercent(h.targetWeight)),
                            })
                          }
                          className={`${inputBase} text-left tabular-nums`}
                          inputMode="decimal"
                          placeholder="10.0%"
                        />
                      </td>
                      <td className="px-2 py-2 text-left">
                        <div className="w-full rounded-lg border border-black/10 bg-surface px-2 py-1.5 text-left text-sm font-semibold tabular-nums text-ink-soft">
                          {formatPercent(parsePercent(h.currentWeight))}
                        </div>
                      </td>
                      <td className="px-2 py-2 text-left">
                        <input
                          value={String(h.shares)}
                          readOnly={fromBroker}
                          title={fromBroker ? tr("From Freedom24") : undefined}
                          onChange={(e) => updateHolding(h.id, { shares: Number(e.target.value) || 0 })}
                          className={`${inputBase} text-left tabular-nums`}
                          inputMode="decimal"
                          placeholder="0"
                        />
                      </td>
                      <td className="px-2 py-2 text-left">
                        <input
                          value={h.avgBuyPrice}
                          readOnly={fromBroker}
                          title={fromBroker ? tr("From Freedom24") : undefined}
                          onChange={(e) => updateHolding(h.id, { avgBuyPrice: e.target.value })}
                          onBlur={() => updateHolding(h.id, { avgBuyPrice: formatUsd(parseUsd(h.avgBuyPrice)) })}
                          className={`${inputBase} text-left tabular-nums`}
                          inputMode="decimal"
                          placeholder="$0.00"
                        />
                      </td>
                      <td className="px-2 py-2 text-left">
                        <input
                          value={h.marketPrice}
                          readOnly={fromBroker}
                          title={fromBroker ? tr("From Freedom24") : undefined}
                          onChange={(e) => updateHolding(h.id, { marketPrice: e.target.value })}
                          onBlur={() => updateHolding(h.id, { marketPrice: formatUsd(parseUsd(h.marketPrice)) })}
                          className={`${inputBase} text-left tabular-nums`}
                          inputMode="decimal"
                          placeholder="$0.00"
                        />
                      </td>
                      <td className="px-2 py-2 text-left">
                        <div
                          title={tr("Session change from quotes (Yahoo). Refresh market to update.")}
                          className={[
                            "w-full rounded-lg border border-black/10 bg-surface px-2 py-1.5 text-sm font-semibold tabular-nums",
                            dayChangeCellClass(h.dayChangePercent),
                          ].join(" ")}
                        >
                          {h.dayChangePercent ?? "—"}
                        </div>
                      </td>
                      <td className="px-2 py-2 text-left">
                        <input
                          value={h.marketValue}
                          readOnly={fromBroker}
                          title={fromBroker ? tr("From Freedom24") : undefined}
                          onChange={(e) => updateHolding(h.id, { marketValue: e.target.value })}
                          onBlur={() => updateHolding(h.id, { marketValue: formatUsd(parseUsd(h.marketValue)) })}
                          className={`${inputBase} text-left tabular-nums`}
                          inputMode="decimal"
                          placeholder="$0.00"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <div
                          className={[
                            "w-full rounded-lg border border-black/10 bg-surface px-2 py-1.5 text-sm font-semibold tabular-nums",
                            parseUsd(h.pnl) >= 0 ? "text-emerald-700" : "text-rose-700",
                          ].join(" ")}
                        >
                          {formatUsd(parseUsd(h.pnl))}
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        {!fromBroker ? (
                          <button onClick={() => deleteHolding(h.id)} className={investingToolbarBtn} type="button">
                            {tr("Delete")}
                          </button>
                        ) : null}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-2 py-2 text-center text-sm text-subtle">
                        {expanded[h.id] ? "−" : "+"}
                      </td>
                      <td className="px-2 py-2 text-sm font-semibold text-ink-soft">
                        <Link href={stockHref(h.ticker)} onClick={(e) => e.stopPropagation()} className="underline decoration-black/20 underline-offset-2 hover:text-accent">
                          {h.ticker}
                        </Link>
                      </td>
                      <td className="px-2 py-2 text-sm text-ink-soft">
                        <span className="block truncate" title={h.name}>
                          {h.name}
                        </span>
                        {h.industry && h.industry !== "—" ? (
                          <span className="block truncate text-[11px] text-subtle" title={h.industry}>
                            {h.industry}
                          </span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-left text-sm tabular-nums text-ink-soft">
                        {formatPercent(parsePercent(h.targetWeight))}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-left text-sm tabular-nums text-ink-soft">
                        {formatPercent(parsePercent(h.currentWeight))}
                        {s.target > 0 && Math.abs(s.drift) >= 1 ? (
                          <span
                            className="block text-[11px] text-subtle"
                            title={tr("Current − target, percentage points")}
                          >
                            {s.drift > 0 ? "▲" : "▼"} {Math.abs(s.drift).toFixed(1)} {tr("pp")}
                          </span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-left text-sm tabular-nums text-ink-soft">
                        {h.shares}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-left text-sm tabular-nums text-ink-soft">
                        {formatUsd(parseUsd(h.avgBuyPrice))}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-left text-sm tabular-nums text-ink-soft">
                        {formatUsd(parseUsd(h.marketPrice))}
                      </td>
                      <td
                        className="whitespace-nowrap px-2 py-2 text-left text-sm tabular-nums"
                        title={tr("Session change from quotes. Refresh market to update.")}
                      >
                        <span className={`font-semibold ${dayChangeCellClass(h.dayChangePercent)}`}>
                          {h.dayChangePercent ?? "—"}
                        </span>
                        {s.dayUsd != null ? (
                          <span className="block text-[11px] text-subtle">{signedUsd(s.dayUsd)}</span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-left text-sm tabular-nums text-ink-soft">
                        {formatUsd(parseUsd(h.marketValue))}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-left text-sm tabular-nums">
                        <span className={`font-semibold ${toneClass(s.pnl)}`}>{signedUsd(s.pnl)}</span>
                        <span className={`block text-[11px] ${toneClass(s.pnlPct)}`}>{signedPct(s.pnlPct)}</span>
                      </td>
                    </>
                  )}
                </tr>
                {expanded[h.id] ? (
                  <tr className="border-t border-black/5 bg-surface/70">
                    <td colSpan={mode === "edit" ? 12 : 11} className="px-4 py-3 text-sm">
                      {mode === "edit" ? (
                        <div className="grid gap-2 md:grid-cols-2">
                          <label className="text-xs text-muted">
                            {tr("Industry")}
                            <input
                              value={h.industry}
                              onChange={(e) => updateHolding(h.id, { industry: e.target.value })}
                              className={`${inputBase} mt-1`}
                              placeholder="ETF / Tech / ..."
                            />
                          </label>
                        </div>
                      ) : (
                        <HoldingDetails h={h} s={s} />
                      )}
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
        {holdings.length > 0 && !isFiltered ? (
          <tfoot>
            <tr className="border-t-2 border-black/15 bg-background text-sm font-semibold text-ink">
              <td className="px-2 py-2.5" />
              <td className="px-2 py-2.5">{tr("Total")}</td>
              <td className="px-2 py-2.5 text-xs font-normal text-muted">
                {tr("{n} positions · cost {v}", { n: holdings.length, v: formatUsd(totals.totalCost) })}
              </td>
              <td
                className={`px-2 py-2.5 ${Math.abs(totals.totalTarget - 100) > 0.5 && totals.totalTarget > 0 ? "text-amber-700" : ""}`}
                title={Math.abs(totals.totalTarget - 100) > 0.5 ? tr("Targets should add up to 100%") : undefined}
              >
                {formatPercent(totals.totalTarget)}
              </td>
              <td className="px-2 py-2.5">{formatPercent(totals.totalCurrent)}</td>
              <td className="px-2 py-2.5" colSpan={3} />
              <td className="whitespace-nowrap px-2 py-2.5">
                {totals.hasQuotes ? (
                  <>
                    <span className={toneClass(totals.dayUsd)}>{signedUsd(totals.dayUsd)}</span>
                    <span className={`block text-[11px] font-normal ${toneClass(totals.dayPct)}`}>
                      {signedPct(totals.dayPct, 2)}
                    </span>
                  </>
                ) : (
                  "—"
                )}
              </td>
              <td className="whitespace-nowrap px-2 py-2.5">{formatUsd(totals.totalValue)}</td>
              <td className="whitespace-nowrap px-2 py-2.5">
                <span className={toneClass(totals.totalPnl)}>{signedUsd(totals.totalPnl)}</span>
                <span className={`block text-[11px] font-normal ${toneClass(totals.totalPnlPct)}`}>
                  {signedPct(totals.totalPnlPct)}
                </span>
              </td>
              {mode === "edit" ? <td className="px-2 py-2.5" /> : null}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  </div>
  );
}
