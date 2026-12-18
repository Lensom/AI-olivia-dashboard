"use client";

import { useMemo, useState } from "react";
import { dividendsLast12mUsd } from "@/features/investing/broker-section";
import { useLocale, useT } from "@/lib/i18n";
import { PageSkeleton, SkeletonTiles } from "@/components/skeleton";
import { useAuth } from "@/state/auth-store";
import { useBroker } from "@/state/broker-store";
import { useInvesting } from "@/state/investing-store";
import { formatInvestingAxisDate, formatUsd, parseInvestingDateMs, parsePercent, parseUsd } from "@/features/investing/format";
import { CapitalValueLineChart } from "@/features/investing/charts/capital-value-line-chart";
import { DonutChart } from "@/features/investing/charts/donut-chart";
import { PortfolioAiReview } from "@/features/investing/dashboard/ai-review";
import { buildPositions, buildTotals } from "@/features/investing/dashboard/derive";
import {
  CATEGORICAL,
  CollapsibleCard,
  ConcentrationCard,
  HoldingsHeatmap,
  KpiTile,
  OTHER_COLOR,
  PerformanceBars,
  RebalanceTable,
  SectorBars,
  TodayMovers,
  dashCard,
  mobileRowCard,
  signedPct,
  signedUsd,
  toneClass,
} from "@/features/investing/dashboard/widgets";
import {
  investingPrimarySaveActive,
  investingPrimarySaveDisabled,
  investingToolbarBtn,
  investingToolbarBtnSm,
} from "@/features/investing/ui/investing-classes";

const cellInput = "rounded-lg border border-black/10 bg-white px-2 py-1.5 text-sm outline-none focus:border-black/30 focus:ring-2 focus:ring-black/5";

export default function InvestingDashboardPage() {
  const {
    holdings,
    quotesSource,
    holdingsMeta,
    isHoldingsLoading,
    activitiesSummary,
    refills,
    metrics,
    isMetricsLoading,
    updateMetrics,
    refreshMarketPrices,
    isMarketPricesLoading,
    capitalEntries,
    updateCapitalEntry,
    addCapitalEntry,
    deleteCapitalEntry,
    saveCapitalEntries,
    isCapitalEntriesDirty,
    isCapitalEntriesSaving,
  } = useInvesting();
  const { cashUsd, dividends } = useBroker();
  const { token } = useAuth();
  const t = useT();
  const locale = useLocale();
  const [nowMs] = useState(() => Date.now());
  const [isEditingEntries, setEditingEntries] = useState(false);
  const [metricsDraft, setMetricsDraft] = useState<null | { divYieldPercent: string; beta: string }>(null);

  const positions = useMemo(() => buildPositions(holdings), [holdings]);
  const totals = useMemo(() => buildTotals(positions), [positions]);

  // Money actually deposited (Finance → Refills), not cost basis, which includes reinvested gains.
  const topped = useMemo(() => refills.reduce((a, r) => a + parseUsd(r.amount), 0), [refills]);
  // What the account is worth: positions plus uninvested broker cash.
  const accountValue = totals.value + cashUsd;
  const dividends12m = useMemo(() => dividendsLast12mUsd(dividends, nowMs), [dividends, nowMs]);

  const realized = useMemo(() => {
    const pnl = activitiesSummary.reduce((a, y) => a + parseUsd(y.sales_pnl), 0);
    const fees = activitiesSummary.reduce(
      (a, y) => a + parseUsd(y.purchases_commission) + parseUsd(y.sales_commission),
      0,
    );
    return { pnl, fees };
  }, [activitiesSummary]);

  const divYield = parsePercent(metrics.divYieldPercent ?? "");
  const annualIncome = Number.isFinite(divYield) && divYield > 0 ? (totals.value * divYield) / 100 : null;

  const allocationSlices = useMemo(() => {
    const sorted = [...positions].sort((a, b) => b.weight - a.weight);
    const top = sorted.slice(0, 7);
    const other = sorted.slice(7).reduce((a, p) => a + p.weight, 0);
    // Color follows the ticker (alphabetical slot among those shown), not its rank.
    const slotOf = new Map([...top].map((p) => p.ticker).sort().map((t, i) => [t, i] as const));
    const slices = top.map((p) => ({ label: p.ticker, value: p.weight, color: CATEGORICAL[slotOf.get(p.ticker)!]! }));
    return other > 0 ? [...slices, { label: t("Other"), value: other, color: OTHER_COLOR }] : slices;
  }, [positions, t]);

  const capitalSeries = useMemo(
    () =>
      capitalEntries
        .map((e) => {
          const ms = parseInvestingDateMs(e.date);
          return ms == null ? null : { ms, label: formatInvestingAxisDate(ms), value: parseUsd(e.total_value) };
        })
        .filter((r): r is { ms: number; label: string; value: number } => r != null)
        .sort((a, b) => a.ms - b.ms)
        .map(({ label, value }) => ({ label, value })),
    [capitalEntries],
  );

  async function saveMetrics() {
    if (!metricsDraft) return;
    await updateMetrics({
      divYieldPercent: metricsDraft.divYieldPercent.trim() || "—",
      beta: metricsDraft.beta.trim() || "—",
    });
    setMetricsDraft(null);
  }

  if (positions.length === 0) {
    return isHoldingsLoading ? (
      <div className="space-y-4">
        <SkeletonTiles />
        <PageSkeleton sections={2} />
      </div>
    ) : (
      <div className={`${dashCard} text-sm text-muted`}>{t("No holdings yet — add them or import an XLSX on the Portfolio tab.")}</div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          {totals.hasQuotes ? t("Live prices") : t("Last saved prices")}
          {totals.hasQuotes && quotesSource === "freedom24" ? " · Freedom24" : ""}
          {holdingsMeta.updatedAt ? ` · ${t("portfolio saved {when}", { when: new Date(holdingsMeta.updatedAt).toLocaleString(locale) })}` : ""}
        </span>
        <button
          type="button"
          onClick={() => void refreshMarketPrices().catch(() => {})}
          disabled={isMarketPricesLoading}
          className={isMarketPricesLoading ? investingPrimarySaveDisabled : investingToolbarBtn}
        >
          {isMarketPricesLoading ? t("Refreshing…") : t("Refresh market")}
        </button>
      </div>

      {/* Headline numbers */}
      {/* Phones: value and total return full width (the return has the long explanation), Today and Realized side by side. */}
      <section className="grid grid-cols-2 gap-3 [&>*]:min-w-0 sm:gap-4 xl:grid-cols-4">
        <KpiTile
          hero
          className="col-span-2 sm:col-span-1"
          label="Portfolio value"
          value={formatUsd(totals.value)}
          sub={
            totals.hasQuotes ? (
              <span className={toneClass(totals.dayUsd)}>
                {t("{v} today", { v: `${signedUsd(totals.dayUsd)} (${signedPct(totals.dayPct)})` })}
              </span>
            ) : (
              t("Today's change appears after quotes load")
            )
          }
        />
        {topped > 0 ? (
          <KpiTile
            className="col-span-2 sm:col-span-1"
            label="Total return"
            value={signedUsd(accountValue - topped)}
            valueTone={toneClass(accountValue - topped)}
            sub={
              <>
                <span className={`font-semibold ${toneClass(accountValue - topped)}`}>
                  {signedPct(((accountValue - topped) / topped) * 100, 1)}
                </span>{" "}
                {t("on {v} topped", { v: formatUsd(topped) })}
                {cashUsd > 0 ? ` · ${t("incl. {v} cash", { v: formatUsd(cashUsd) })}` : ""}
                <span className="mt-0.5 block text-subtle">
                  {t("Positions vs cost: {v}", { v: `${signedUsd(totals.pnl)} (${signedPct(totals.pnlPct, 1)})` })}
                </span>
              </>
            }
          />
        ) : (
          // No refills recorded yet: fall back to cost basis so the tile still says something useful.
          <KpiTile
            className="col-span-2 sm:col-span-1"
            label="Total return (vs cost basis)"
            value={signedUsd(totals.pnl)}
            valueTone={toneClass(totals.pnl)}
            sub={
              <>
                <span className={`font-semibold ${toneClass(totals.pnlPct)}`}>{signedPct(totals.pnlPct, 1)}</span>{" "}
                {t("on {v} cost · add deposits under Operations", { v: formatUsd(totals.cost) })}
              </>
            }
          />
        )}
        <KpiTile
          label="Today"
          value={totals.hasQuotes ? signedUsd(totals.dayUsd) : "—"}
          valueTone={toneClass(totals.dayUsd)}
          sub={
            totals.hasQuotes ? (
              <>
                ▲ {t("{n} up", { n: totals.up })} · ▼ {t("{n} down", { n: totals.down })}
              </>
            ) : (
              t("Waiting for quotes")
            )
          }
        />
        <KpiTile
          label="Realized P&L (sales)"
          value={signedUsd(realized.pnl)}
          valueTone={toneClass(realized.pnl)}
          sub={t("Fees paid {v}", { v: formatUsd(realized.fees) })}
        />
      </section>

      {/* Income & risk strip */}
      {/* Phones: a compact "label — value" list under a small header; wider screens: one row of stats. */}
      <section
        className={`${dashCard} py-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-8 sm:gap-y-3 sm:py-4 ${metricsDraft ? "space-y-3 sm:space-y-0" : ""}`}
      >
        {metricsDraft ? (
          <>
            <label className="flex items-center justify-between text-xs text-subtle sm:block">
              {t("Div yield")}
              <input
                value={metricsDraft.divYieldPercent}
                onChange={(e) => setMetricsDraft({ ...metricsDraft, divYieldPercent: e.target.value })}
                className={`${cellInput} ml-2 w-[90px]`}
                placeholder="1.5%"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-subtle sm:block">
              {t("Beta")}
              <input
                value={metricsDraft.beta}
                onChange={(e) => setMetricsDraft({ ...metricsDraft, beta: e.target.value })}
                className={`${cellInput} ml-2 w-[90px]`}
                placeholder="1.10"
              />
            </label>
            <div className="flex justify-end gap-2 sm:ml-auto">
              <button type="button" onClick={() => void saveMetrics()} className={investingPrimarySaveActive}>
                {t("Save")}
              </button>
              <button type="button" onClick={() => setMetricsDraft(null)} className={investingToolbarBtn}>
                {t("Cancel")}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between pb-1.5 sm:hidden">
              <p className="text-xs font-medium text-subtle">{t("Income & risk")}</p>
              <button
                type="button"
                onClick={() => setMetricsDraft({ divYieldPercent: metrics.divYieldPercent, beta: metrics.beta })}
                className={investingToolbarBtnSm}
              >
                {t("Edit")}
              </button>
            </div>
            {[
              ["Div yield", isMetricsLoading ? "…" : metrics.divYieldPercent],
              ["Dividends, last 12 months", dividends.length ? formatUsd(dividends12m) : t("Not recorded")],
              ["Est. annual dividends", annualIncome == null ? "—" : formatUsd(annualIncome)],
              ["Est. monthly", annualIncome == null ? "—" : formatUsd(annualIncome / 12)],
              ["Beta", isMetricsLoading ? "…" : metrics.beta],
              ["Positions", t("{n} · {up} in profit · {down} in loss", { n: positions.length, up: totals.inProfit, down: totals.inLoss })],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex items-baseline justify-between gap-3 border-t border-black/5 py-2 sm:block sm:border-0 sm:py-0"
              >
                <p className="text-xs text-subtle sm:text-[11px]">{t(label)}</p>
                <p className="text-right text-sm font-semibold tabular-nums text-ink sm:text-left">{value}</p>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setMetricsDraft({ divYieldPercent: metrics.divYieldPercent, beta: metrics.beta })}
              className={`${investingToolbarBtn} ml-auto hidden sm:inline-block`}
            >
              {t("Edit")}
            </button>
          </>
        )}
      </section>

      <PortfolioAiReview token={token} />

      {/* Today */}
      <section className="grid gap-4 [&>*]:min-w-0 lg:grid-cols-3">
        <CollapsibleCard id="portfolio-map" title="Portfolio map" hint="Each tile is a holding, sized by weight and colored by today's move." className="lg:col-span-2">
          <div className="mt-3">
            <HoldingsHeatmap positions={positions} />
          </div>
        </CollapsibleCard>
        <CollapsibleCard id="today-movers" title="Today's movers" hint="Session change and its $ effect on your position.">
          <TodayMovers positions={positions} />
        </CollapsibleCard>
      </section>

      {/* Performance & allocation */}
      <section className="grid gap-4 [&>*]:min-w-0 lg:grid-cols-2">
        <CollapsibleCard id="winners-losers" title="Winners & losers" hint="Total return on cost per holding.">
          <PerformanceBars positions={positions} />
        </CollapsibleCard>
        <CollapsibleCard id="allocation" title="Allocation" hint="By holding and by industry.">
          <div className="mt-3">
            <DonutChart title="By holding" slices={allocationSlices} size={180} />
          </div>
          <div className="mt-5 border-t border-black/5 pt-4">
            <p className="text-xs font-medium text-subtle">{t("By industry")}</p>
            <SectorBars positions={positions} />
          </div>
        </CollapsibleCard>
      </section>

      {/* Risk & actions */}
      <section className="grid gap-4 [&>*]:min-w-0 lg:grid-cols-5">
        <CollapsibleCard id="concentration" title="Concentration risk" className="lg:col-span-2">
          <ConcentrationCard positions={positions} />
        </CollapsibleCard>
        <CollapsibleCard id="rebalance" title="Rebalance to target" hint="What to buy or trim to match your target weights." className="lg:col-span-3">
          <RebalanceTable positions={positions} totalValue={totals.value} />
        </CollapsibleCard>
      </section>

      {/* Capital history */}
      <section className="grid gap-4 [&>*]:min-w-0 lg:grid-cols-2">
        <CollapsibleCard id="capital-chart" title="Portfolio value over time" hint="From capital tracking entries (total value).">
          <CapitalValueLineChart data={capitalSeries} bare />
        </CollapsibleCard>
        <CollapsibleCard
            id="capital-entries"
            title="Capital entries"
            hint="Deposits and portfolio total over time."
            right={
              isEditingEntries ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void saveCapitalEntries()}
                    disabled={!isCapitalEntriesDirty || isCapitalEntriesSaving}
                    className={
                      !isCapitalEntriesDirty || isCapitalEntriesSaving
                        ? investingPrimarySaveDisabled
                        : investingPrimarySaveActive
                    }
                  >
                    {isCapitalEntriesSaving ? t("Saving…") : t("Save")}
                  </button>
                  <button type="button" onClick={addCapitalEntry} className={investingToolbarBtn}>
                    {t("Add row")}
                  </button>
                  <button type="button" onClick={() => setEditingEntries(false)} className={investingToolbarBtn}>
                    {t("Done")}
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setEditingEntries(true)} className={investingToolbarBtn}>
                  {t("Edit table")}
                </button>
              )
            }
          >
          {/* Phones: one card per entry. */}
          <ul className="mt-4 space-y-2 sm:hidden">
            {capitalEntries.map((d) =>
              isEditingEntries ? (
                <li key={d.id} className={`${mobileRowCard} grid grid-cols-2 gap-2`}>
                  <label className="col-span-2 text-[11px] text-subtle">
                    {t("Date")}
                    <input value={d.date} onChange={(e) => updateCapitalEntry(d.id, { date: e.target.value })} className={`${cellInput} mt-0.5 w-full`} />
                  </label>
                  <label className="text-[11px] text-subtle">
                    {t("Invested sum")}
                    <input
                      value={d.deposit}
                      onChange={(e) => updateCapitalEntry(d.id, { deposit: e.target.value })}
                      className={`${cellInput} mt-0.5 w-full text-right`}
                      inputMode="decimal"
                    />
                  </label>
                  <label className="text-[11px] text-subtle">
                    {t("Total value")}
                    <input
                      value={d.total_value}
                      onChange={(e) => updateCapitalEntry(d.id, { total_value: e.target.value })}
                      className={`${cellInput} mt-0.5 w-full text-right`}
                      inputMode="decimal"
                    />
                  </label>
                  <button type="button" onClick={() => deleteCapitalEntry(d.id)} className={`${investingToolbarBtn} col-span-2 justify-self-end`}>
                    {t("Delete")}
                  </button>
                </li>
              ) : (
                <li key={d.id} className={mobileRowCard}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-ink">{d.date}</span>
                    <span className={`text-sm font-semibold tabular-nums ${toneClass(parsePercent(d.roi_percent))}`}>{d.roi_percent || "—"}</span>
                  </div>
                  <dl className="mt-1.5 grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                    {(
                      [
                        ["Invested sum", d.deposit, ""],
                        ["Total value", d.total_value, ""],
                        ["1Y", d.one_year_percent, toneClass(parsePercent(d.one_year_percent))],
                      ] as const
                    ).map(([label, value, tone]) => (
                      <div key={label} className="min-w-0">
                        <dt className="text-subtle">{t(label)}</dt>
                        <dd className={`truncate font-medium ${tone || "text-ink-soft"}`}>{value || "—"}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ),
            )}
          </ul>
          <div className="mt-4 hidden overflow-x-auto rounded-xl border border-black/5 sm:block">
            <table className="w-full border-collapse text-left">
              <thead className="bg-sunken text-xs text-subtle">
                <tr>
                  <th className="px-3 py-2.5 font-medium">{t("Date")}</th>
                  <th className="px-3 py-2.5 text-right font-medium">{t("Invested sum")}</th>
                  <th className="px-3 py-2.5 text-right font-medium">{t("Total value")}</th>
                  <th className="px-3 py-2.5 text-right font-medium">%</th>
                  <th className="px-3 py-2.5 text-right font-medium">{t("1Y")}</th>
                  {isEditingEntries ? <th className="px-3 py-2.5 text-right font-medium">{t("Actions")}</th> : null}
                </tr>
              </thead>
              <tbody>
                {capitalEntries.map((d) => (
                  <tr key={d.id} className="border-t border-black/5 text-sm">
                    <td className="px-3 py-2.5 text-ink-soft">
                      {isEditingEntries ? (
                        <input
                          value={d.date}
                          onChange={(e) => updateCapitalEntry(d.id, { date: e.target.value })}
                          className={`${cellInput} w-[120px]`}
                        />
                      ) : (
                        d.date
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-soft">
                      {isEditingEntries ? (
                        <input
                          value={d.deposit}
                          onChange={(e) => updateCapitalEntry(d.id, { deposit: e.target.value })}
                          className={`${cellInput} w-[110px] text-right`}
                        />
                      ) : (
                        d.deposit
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-soft">
                      {isEditingEntries ? (
                        <input
                          value={d.total_value}
                          onChange={(e) => updateCapitalEntry(d.id, { total_value: e.target.value })}
                          className={`${cellInput} w-[110px] text-right`}
                        />
                      ) : (
                        d.total_value
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-soft">{d.roi_percent}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-soft">{d.one_year_percent}</td>
                    {isEditingEntries ? (
                      <td className="px-3 py-2.5 text-right">
                        <button type="button" onClick={() => deleteCapitalEntry(d.id)} className={investingToolbarBtn}>
                          {t("Delete")}
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CollapsibleCard>
      </section>
    </div>
  );
}
