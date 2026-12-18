"use client";

/*
 * Investing → Holdings: the positions table with View and Edit modes. The numbers live in
 * features/investing/holdings/stats.ts, the table, phone cards and notices next to it; this page keeps the state,
 * the toolbar and the import, sync and autofill actions.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { formatPercent, formatUsd } from "@/features/investing/format";
import { HoldingCards } from "@/features/investing/holdings/cards";
import { ImportResultNotice, type ImportResult } from "@/features/investing/holdings/notices";
import {
  FILTERS,
  filterCounts as countFilters,
  holdingTotals,
  importErrorMessage,
  rowStats,
  visibleHoldings,
  type RowFilter,
  type SortKey,
} from "@/features/investing/holdings/stats";
import { HoldingsTable } from "@/features/investing/holdings/table";
import {
  investingMetaBadge,
  scrollRow,
  investingPageStack,
  investingPrimarySaveActive,
  investingPrimarySaveDisabled,
  investingToolbarBtn,
} from "@/features/investing/ui/investing-classes";
import { apiFetch } from "@/lib/api";
import { useLocale, useT } from "@/lib/i18n";
import { SkeletonRows } from "@/components/skeleton";
import { useAuth } from "@/state/auth-store";
import { useInvesting } from "@/state/investing-store";

export default function InvestingTablePage() {
  const { token } = useAuth();
  const {
    holdings,
    holdingsMeta,
    isHoldingsLoading,
    metrics,
    isMetricsLoading,
    refreshMetrics,
    updateHolding,
    addHolding,
    deleteHolding,
    reset,
    saveHoldings,
    refreshMarketPrices,
    isMarketPricesLoading,
    isHoldingsDirty,
    isHoldingsSaving,
    importHoldings,
    syncHoldingsFromFreedom24,
    autofillHoldingProfiles,
  } = useInvesting();
  const tr = useT();
  const locale = useLocale();
  const [mode, setMode] = useState<"view" | "edit">("view");
  const [expandedRowIds, setExpandedRowIds] = useState<Record<string, boolean>>({});
  const [sortBy, setSortBy] = useState<SortKey>("ticker");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [search, setSearch] = useState("");
  const [rowFilter, setRowFilter] = useState<RowFilter>("all");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  // Freedom24 sync shows only for the account its API keys belong to (GET /broker/freedom24/status).
  const [f24Connected, setF24Connected] = useState(false);
  // Positions come from Freedom24: shares and prices are the broker's; targets, names and industries stay yours.
  const fromBroker = !!holdingsMeta.fromBroker;
  useEffect(() => {
    if (!token) return;
    let alive = true;
    apiFetch<{ connected: boolean }>("/broker/freedom24/status", { token })
      .then((r) => alive && setF24Connected(r.connected))
      .catch(() => alive && setF24Connected(false));
    return () => {
      alive = false;
    };
  }, [token]);
  const [isAutofilling, setAutofilling] = useState(false);
  const [autofillResult, setAutofillResult] = useState<string | null>(null);

  // Warn before closing the tab with unsaved edits (imports and autofill are unsaved until Save).
  useEffect(() => {
    if (!isHoldingsDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isHoldingsDirty]);

  async function handleImportFile(file: File | undefined) {
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    try {
      const summary = await importHoldings(file);
      setImportResult({ ok: true, source: "file", summary });
      setMode("edit");
    } catch (err) {
      setImportResult({ ok: false, source: "file", message: importErrorMessage(err) });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  /** Shares and prices from Freedom24 into the table (unsaved until Save); your targets and industries stay. */
  async function handleSyncFreedom24() {
    setImporting(true);
    setImportResult(null);
    try {
      const summary = await syncHoldingsFromFreedom24();
      setImportResult({ ok: true, source: "freedom24", summary });
      setMode("edit");
    } catch (err) {
      setImportResult({ ok: false, source: "freedom24", message: importErrorMessage(err) });
    } finally {
      setImporting(false);
    }
  }

  async function handleAutofill() {
    setAutofilling(true);
    setAutofillResult(null);
    try {
      const { filled, notFound } = await autofillHoldingProfiles();
      if (filled.length === 0 && notFound.length === 0) {
        setAutofillResult(tr("Every holding already has a name and industry."));
      } else {
        setAutofillResult(
          [
            filled.length ? tr("Filled {list} — review and press Save.", { list: filled.join(", ") }) : "",
            notFound.length ? tr("No data for {list}.", { list: notFound.join(", ") }) : "",
          ]
            .filter(Boolean)
            .join(" "),
        );
      }
    } catch (err) {
      setAutofillResult(tr("Autofill failed: {v}", { v: tr(importErrorMessage(err)) }));
    } finally {
      setAutofilling(false);
    }
  }

  const totals = useMemo(() => holdingTotals(holdings), [holdings]);

  const statsById = useMemo(
    () => new Map(holdings.map((h) => [h.id, rowStats(h, totals.totalValue)])),
    [holdings, totals.totalValue],
  );

  const sortedHoldings = useMemo(
    () => visibleHoldings(holdings, statsById, { edit: mode === "edit", search, filter: rowFilter, sortBy, sortDir }),
    [holdings, sortBy, sortDir, search, rowFilter, mode, statsById],
  );

  const filterCounts = useMemo(() => countFilters(statsById.values()), [statsById]);

  function toggleSort(key: SortKey) {
    if (sortBy === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortBy(key);
    setSortDir("asc");
  }

  function toggleExpanded(id: string) {
    setExpandedRowIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const isFiltered = mode === "view" && (search.trim() !== "" || rowFilter !== "all");

  return (
    <div className={investingPageStack}>
      <p className="text-sm text-muted">
        {tr("Day % is today’s session move from market data — use Refresh market.")}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`${scrollRow} text-xs text-muted`}>
          <span className={investingMetaBadge}>{tr("Total value {v}", { v: formatUsd(totals.totalValue) })}</span>
          <span className={investingMetaBadge}>{tr("Target sum {v}", { v: formatPercent(totals.totalTarget) })}</span>
          <span className={investingMetaBadge}>{tr("Current sum {v}", { v: formatPercent(totals.totalCurrent) })}</span>
          <span className={investingMetaBadge}>
            {tr("Source {v}", { v: fromBroker ? "Freedom24" : holdingsMeta.source })}
            {holdingsMeta.updatedAt ? ` · ${tr("synced {when}", { when: new Date(holdingsMeta.updatedAt).toLocaleString(locale) })}` : ""}
          </span>
          <span className={investingMetaBadge}>{tr("Div yield")} {isMetricsLoading ? "…" : metrics.divYieldPercent}</span>
          <span className={investingMetaBadge}>{tr("Beta")} {isMetricsLoading ? "…" : metrics.beta}</span>
        </div>

        <div className={scrollRow}>
          <button
            onClick={() => void refreshMarketPrices().catch(() => {})}
            disabled={isMarketPricesLoading}
            className={[
              "transition",
              isMarketPricesLoading ? investingPrimarySaveDisabled : investingToolbarBtn,
            ].join(" ")}
          >
            {isMarketPricesLoading ? tr("Refreshing…") : tr("Refresh market")}
          </button>
          <button
            onClick={() => void refreshMetrics().catch(() => {})}
            disabled={isMetricsLoading}
            className={[
              "transition",
              isMetricsLoading ? investingPrimarySaveDisabled : investingToolbarBtn,
            ].join(" ")}
          >
            {isMetricsLoading ? tr("Refreshing metrics…") : tr("Refresh metrics")}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xlsm,.csv"
            className="hidden"
            onChange={(e) => void handleImportFile(e.target.files?.[0])}
          />
          {!fromBroker ? (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting}
            title={tr("Columns: Ticker, Qty, Entry Price, Price, Value")}
            className={["transition", isImporting ? investingPrimarySaveDisabled : investingToolbarBtn].join(" ")}
          >
            {isImporting ? tr("Importing…") : tr("Import XLSX")}
          </button>
          ) : null}
          {f24Connected && !fromBroker ? (
            <button
              type="button"
              onClick={() => void handleSyncFreedom24()}
              disabled={isImporting}
              title={tr("Shares, average and market prices from Freedom24. Your targets and industries stay. Review, then Save.")}
              className={["transition", isImporting ? investingPrimarySaveDisabled : investingToolbarBtn].join(" ")}
            >
              {isImporting ? tr("Syncing…") : tr("Sync Freedom24")}
            </button>
          ) : null}
          <div className="flex rounded-full border border-black/10 bg-white p-1">
            <button
              type="button"
              onClick={() => setMode("view")}
              className={[
                "rounded-full px-3 py-1.5 text-xs font-medium transition",
                mode === "view" ? "bg-sunken text-ink" : "text-muted hover:bg-surface",
              ].join(" ")}
            >
              {tr("View")}
            </button>
            <button
              type="button"
              onClick={() => setMode("edit")}
              className={[
                "rounded-full px-3 py-1.5 text-xs font-medium transition",
                mode === "edit" ? "bg-sunken text-ink" : "text-muted hover:bg-surface",
              ].join(" ")}
            >
              {tr("Edit")}
            </button>
          </div>

          {mode === "edit" ? (
            <>
              <button
                onClick={() => void saveHoldings().catch(() => {})}
                disabled={!isHoldingsDirty || isHoldingsSaving}
                className={[
                  "transition",
                  !isHoldingsDirty || isHoldingsSaving ? investingPrimarySaveDisabled : investingPrimarySaveActive,
                ].join(" ")}
              >
                {isHoldingsSaving ? tr("Saving…") : tr("Save")}
              </button>
              {!fromBroker ? (
                <button onClick={addHolding} className={investingPrimarySaveActive}>
                  {tr("Add row")}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void handleAutofill()}
                disabled={isAutofilling}
                title={tr("Fill empty names and industries from Finviz")}
                className={["transition", isAutofilling ? investingPrimarySaveDisabled : investingToolbarBtn].join(" ")}
              >
                {isAutofilling ? tr("Looking up…") : tr("Autofill names & industry")}
              </button>
              <button onClick={reset} className={investingToolbarBtn}>
                {tr("Reset")}
              </button>
            </>
          ) : null}
        </div>
      </div>

      {isHoldingsDirty ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <span>
            <span aria-hidden>●</span> {tr("Unsaved changes — press Save to store them in the database.")}
          </span>
          {mode === "view" ? (
            <button type="button" onClick={() => setMode("edit")} className={investingToolbarBtn}>
              {tr("Go to Edit")}
            </button>
          ) : null}
        </div>
      ) : null}

      {autofillResult ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-black/10 bg-surface px-4 py-3 text-sm text-ink-2">
          <p>{autofillResult}</p>
          <button type="button" onClick={() => setAutofillResult(null)} className="text-xs opacity-70 hover:opacity-100">
            {tr("Dismiss")}
          </button>
        </div>
      ) : null}

      {importResult ? <ImportResultNotice importResult={importResult} onDismiss={() => setImportResult(null)} /> : null}

      {mode === "view" ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search ticker, name, industry…")}
            aria-label={tr("Search holdings")}
            className="w-full max-w-xs rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-sm text-ink-soft outline-none placeholder:text-faint focus:border-black/20"
          />
          <div className="scroll-row flex flex-wrap gap-1.5" role="group" aria-label={tr("Filter holdings")}>
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setRowFilter(f.key)}
                className={[
                  "rounded-full px-3 py-1.5 text-xs font-medium transition",
                  rowFilter === f.key
                    ? "bg-ink text-paper"
                    : "border border-black/10 bg-white text-ink-2 hover:bg-surface",
                ].join(" ")}
              >
                {tr(f.label)} <span className="opacity-60">{filterCounts[f.key]}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Phones, View mode: one card per holding; tap it for the details. */}
      {isHoldingsLoading && !holdings.length ? <SkeletonRows rows={8} className="rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card" /> : null}
      {mode === "view" && !(isHoldingsLoading && !holdings.length) ? (
        <HoldingCards
          holdings={holdings}
          sortedHoldings={sortedHoldings}
          statsById={statsById}
          totals={totals}
          isFiltered={isFiltered}
          expanded={expandedRowIds}
          onToggle={toggleExpanded}
        />
      ) : null}

      {isHoldingsLoading && !holdings.length ? null : (
        <HoldingsTable
          mode={mode}
          holdings={holdings}
          sortedHoldings={sortedHoldings}
          statsById={statsById}
          totals={totals}
          isFiltered={isFiltered}
          fromBroker={fromBroker}
          expanded={expandedRowIds}
          onToggle={toggleExpanded}
          sort={{ by: sortBy, dir: sortDir }}
          onSort={toggleSort}
          updateHolding={updateHolding}
          deleteHolding={deleteHolding}
        />
      )}
    </div>
  );
}
