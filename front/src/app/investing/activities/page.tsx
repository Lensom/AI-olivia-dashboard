"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatUsd, parseInvestingDateMs, parseUsd } from "@/features/investing/format";
import {
  investingMetaBadge,
  investingPageStack,
  investingPrimarySaveActive,
  investingPrimarySaveDisabled,
  investingSubsectionStack,
  investingTableScrollWrap,
  investingToolbarBtn,
  scrollRow,
} from "@/features/investing/ui/investing-classes";
import { AddActivityDialog } from "@/features/investing/activity-dialog";
import { InvestingSubsectionHeader } from "@/features/investing/ui/investing-subsection-header";
import {
  useInvesting,
  type InvestingActivitiesImportSummary,
  type InvestingActivity,
} from "@/state/investing-store";
import { useLocale, useT } from "@/lib/i18n";

/** Trades drawn at once: a broker import can bring thousands, and the edit view is a row of inputs each. */
const PAGE = 100;

function importErrorMessage(err: unknown): string {
  const raw = (err as { message?: string })?.message ?? "Unknown error";
  try {
    const detail = (JSON.parse(raw) as { detail?: unknown }).detail;
    if (typeof detail === "string") return detail;
  } catch {
    // Not a FastAPI JSON error body.
  }
  return raw;
}

function inputBaseClasses() {
  return "w-full rounded-lg border border-black/10 bg-white/90 px-2 py-1 text-sm text-ink-soft outline-none placeholder:text-faint focus:border-black/20 focus:bg-white";
}

function toneClass(n: number): string {
  if (n > 0) return "text-emerald-700";
  if (n < 0) return "text-rose-700";
  return "text-muted";
}

function signedUsd(n: number): string {
  return `${n > 0 ? "+" : ""}${formatUsd(n)}`;
}

/** USD figures are computed server-side on save; fall back to the native amount until then. */
function usd(row: InvestingActivity) {
  return {
    amount: parseUsd(row.amount_usd ?? row.amount),
    pnl: parseUsd(row.gains_losses_usd ?? row.gains_losses),
    fee: parseUsd(row.commission_usd ?? row.commission),
  };
}

type TypeFilter = "all" | "buy" | "sell";

const chip = (active: boolean) =>
  [
    "rounded-full px-3 py-1.5 text-xs font-medium transition",
    active ? "bg-ink text-paper" : "border border-black/10 bg-white text-ink-2 hover:bg-surface",
  ].join(" ");

export default function InvestingActivitiesPage() {
  const {
    activities,
    activitiesSummary,
    activitiesMeta,
    isActivitiesLoading,
    isActivitiesSaving,
    isActivitiesDirty,
    updateActivity,
    deleteActivity,
    saveActivities,
    importActivities,
  } = useInvesting();
  const tr = useT();
  const locale = useLocale();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<
    { ok: true; summary: InvestingActivitiesImportSummary } | { ok: false; message: string } | null
  >(null);

  async function handleImportFile(file: File | undefined) {
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    try {
      const summary = await importActivities(file);
      setImportResult({ ok: true, summary });
      if (summary.added > 0) {
        // Show the new rows: they sit at the top in Edit mode, unfiltered.
        setMode("edit");
        setSearch("");
        setTypeFilter("all");
        setYearFilter("all");
      }
    } catch (err) {
      setImportResult({ ok: false, message: importErrorMessage(err) });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const [mode, setMode] = useState<"view" | "edit">("view");
  const fromBroker = !!activitiesMeta.fromBroker;
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [yearFilter, setYearFilter] = useState<number | "all">("all");
  const [isTickersOpen, setTickersOpen] = useState(false);
  const [isYearlyOpen, setYearlyOpen] = useState(false);
  const [addType, setAddType] = useState<"buy" | "sell" | null>(null);

  useEffect(() => {
    if (!isActivitiesDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isActivitiesDirty]);

  const withMeta = useMemo(
    () =>
      activities.map((row, index) => {
        const t = parseInvestingDateMs(row.date);
        return { row, index, t, year: t == null ? null : new Date(t).getUTCFullYear() };
      }),
    [activities],
  );

  const years = useMemo(
    () => [...new Set(withMeta.map((r) => r.year).filter((y): y is number => y != null))].sort((a, b) => b - a),
    [withMeta],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = withMeta.filter(({ row, year }) => {
      // Rows still being filled in (no ticker or date) always stay visible while editing.
      if (mode === "edit" && (!row.ticker.trim() || year == null)) return true;
      if (typeFilter !== "all" && row.type !== typeFilter) return false;
      if (yearFilter !== "all" && year !== yearFilter) return false;
      if (q && ![row.ticker, row.name, row.category].some((v) => (v ?? "").toLowerCase().includes(q))) return false;
      return true;
    });
    // Newest first in View; Edit keeps stored order so rows don't jump while a date is typed.
    return mode === "view" ? [...rows].sort((a, b) => (b.t ?? Infinity) - (a.t ?? Infinity)) : rows;
  }, [withMeta, search, typeFilter, yearFilter, mode]);

  const summary = useMemo(() => {
    let bought = 0;
    let sold = 0;
    let pnl = 0;
    let fees = 0;
    let buys = 0;
    let sells = 0;
    for (const { row } of visible) {
      const u = usd(row);
      fees += u.fee;
      if (row.type === "sell") {
        sells += 1;
        sold += u.amount;
        pnl += u.pnl;
      } else {
        buys += 1;
        bought += u.amount;
      }
    }
    return { bought, sold, pnl, fees, buys, sells };
  }, [visible]);

  const typeCounts = useMemo(
    () => ({
      all: activities.length,
      buy: activities.filter((a) => a.type === "buy").length,
      sell: activities.filter((a) => a.type === "sell").length,
    }),
    [activities],
  );

  const byTicker = useMemo(() => {
    const map = new Map<
      string,
      { ticker: string; name: string; buys: number; sells: number; bought: number; sold: number; pnl: number; fees: number; last: number | null }
    >();
    for (const { row, t } of withMeta) {
      const ticker = row.ticker.trim().toUpperCase();
      if (!ticker) continue;
      const cur = map.get(ticker) ?? { ticker, name: row.name, buys: 0, sells: 0, bought: 0, sold: 0, pnl: 0, fees: 0, last: null };
      const u = usd(row);
      cur.fees += u.fee;
      if (row.type === "sell") {
        cur.sells += 1;
        cur.sold += u.amount;
        cur.pnl += u.pnl;
      } else {
        cur.buys += 1;
        cur.bought += u.amount;
      }
      if (t != null && (cur.last == null || t > cur.last)) cur.last = t;
      map.set(ticker, cur);
    }
    return [...map.values()].sort((a, b) => b.bought - a.bought);
  }, [withMeta]);

  const isFiltered = search.trim() !== "" || typeFilter !== "all" || yearFilter !== "all";
  // A new filter or mode starts again from the first page; "Show more" grows only the list it was pressed on.
  const listKey = [search, typeFilter, yearFilter, mode].join("|");
  const [more, setMore] = useState({ key: listKey, n: PAGE });
  const limit = more.key === listKey ? more.n : PAGE;
  const shown = visible.length > limit ? visible.slice(0, limit) : visible;
  const colCount = mode === "edit" ? 13 : 9;

  return (
    <div className={investingPageStack}>
      {addType ? <AddActivityDialog key={addType} initialType={addType} onClose={() => setAddType(null)} /> : null}
      <p className="text-sm text-muted">
        {fromBroker
          ? tr("Every buy and sell, straight from Freedom24 — new trades appear by themselves. Nothing to import or type in.")
          : tr("Every buy and sell. USD amounts and FX rates are calculated when you save.")}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`${investingMetaBadge} ${fromBroker ? "border-emerald-200 bg-emerald-50 text-emerald-800" : ""}`}>
          {fromBroker ? "Freedom24 · " : ""}
          {activitiesMeta.updatedAt ? tr("Synced {when}", { when: new Date(activitiesMeta.updatedAt).toLocaleString(locale) }) : tr("Not synced")}
        </span>
        {/* Import, add and edit only for a hand-kept table; trades from the broker are read-only. */}
        {!fromBroker ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xlsm,.csv"
            className="hidden"
            onChange={(e) => void handleImportFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting}
            title={tr("Broker trade export: Trade#, Time, Ticker, Direction, Price, Quantity, Amount, Fee, Profit")}
            className={["transition", isImporting ? investingPrimarySaveDisabled : investingToolbarBtn].join(" ")}
          >
            {isImporting ? tr("Importing…") : tr("Import XLSX")}
          </button>
          <button type="button" onClick={() => setAddType("buy")} className={investingToolbarBtn}>
            {tr("Add purchase")}
          </button>
          <button type="button" onClick={() => setAddType("sell")} className={investingToolbarBtn}>
            {tr("Add sale")}
          </button>
          <div className="flex rounded-full border border-black/10 bg-white p-1">
            {(["view", "edit"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={[
                  "rounded-full px-3 py-1.5 text-xs font-medium capitalize transition",
                  mode === m ? "bg-sunken text-ink" : "text-muted hover:bg-surface",
                ].join(" ")}
              >
                {m === "view" ? tr("View") : tr("Edit")}
              </button>
            ))}
          </div>
          {mode === "edit" ? (
            <button
                type="button"
                onClick={() => void saveActivities()}
                disabled={!isActivitiesDirty || isActivitiesSaving || isActivitiesLoading}
                className={[
                  "transition",
                  !isActivitiesDirty || isActivitiesSaving || isActivitiesLoading
                    ? investingPrimarySaveDisabled
                    : investingPrimarySaveActive,
                ].join(" ")}
              >
                {isActivitiesSaving ? tr("Saving…") : tr("Save")}
              </button>
          ) : null}
        </div>
        ) : null}
      </div>

      {isActivitiesDirty ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <span>
            <span aria-hidden>●</span> {tr("Unsaved changes — press Save to store them and recalculate USD amounts.")}
          </span>
          {mode === "view" ? (
            <button type="button" onClick={() => setMode("edit")} className={investingToolbarBtn}>
              {tr("Go to Edit")}
            </button>
          ) : null}
        </div>
      ) : null}

      {importResult ? (
        <div
          className={[
            "flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
            importResult.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900",
          ].join(" ")}
        >
          {importResult.ok ? (
            <div className="grid gap-0.5">
              <p className="font-medium">
                {importResult.summary.added > 0
                  ? tr("Added {n} trades ({buys} buys, {sells} sells) at the top — review and press Save.", {
                      n: importResult.summary.added,
                      buys: importResult.summary.addedBuys,
                      sells: importResult.summary.addedSells,
                    })
                  : tr("No new trades — everything in this file is already recorded.")}
              </p>
              {importResult.summary.duplicates > 0 ? (
                <p>{tr("Already recorded, skipped: {n}", { n: importResult.summary.duplicates })}</p>
              ) : null}
              {importResult.summary.skippedFx > 0 ? (
                <p>{tr("Currency exchanges (e.g. RUR/USD), skipped: {n}", { n: importResult.summary.skippedFx })}</p>
              ) : null}
              {importResult.summary.invalid.length > 0 ? (
                <p>
                  {tr("Couldn’t read {n}:", { n: importResult.summary.invalid.length })}{" "}
                  {importResult.summary.invalid.slice(0, 5).join("; ")}
                  {importResult.summary.invalid.length > 5 ? "; …" : ""}
                </p>
              ) : null}
            </div>
          ) : (
            <p>{tr("Import failed: {v}", { v: tr(importResult.message) })}</p>
          )}
          <button type="button" onClick={() => setImportResult(null)} className="text-xs opacity-70 hover:opacity-100">
            {tr("Dismiss")}
          </button>
        </div>
      ) : null}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={tr("Search ticker, name, category…")}
          aria-label={tr("Search activities")}
          className="w-full rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-sm text-ink-soft outline-none placeholder:text-faint focus:border-black/20 sm:max-w-xs"
        />
        <div className={`${scrollRow} sm:contents`}>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr("Filter by type")}>
          {(
            [
              ["all", "All"],
              ["buy", "Buys"],
              ["sell", "Sells"],
            ] as const
          ).map(([key, label]) => (
            <button key={key} type="button" onClick={() => setTypeFilter(key)} className={chip(typeFilter === key)}>
              {tr(label)} <span className="opacity-60">{typeCounts[key]}</span>
            </button>
          ))}
        </div>
        {/* Two groups each with its own selected pill: a divider keeps them from reading as one. */}
        <span aria-hidden className="mx-0.5 h-5 w-px self-center bg-black/15" />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr("Filter by year")}>
          {(["all", ...years] as const).map((y) => (
            <button key={y} type="button" onClick={() => setYearFilter(y)} className={chip(yearFilter === y)}>
              {y === "all" ? tr("All years") : y}
            </button>
          ))}
        </div>
        </div>
      </div>

      {/* Summary of what is shown */}
      <section className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl border border-black/5 bg-white/90 px-4 py-4 shadow-card sm:flex sm:flex-wrap sm:gap-x-8 sm:px-5">
        {[
          {
            label: isFiltered ? "Trades shown" : "Trades",
            value: `${visible.length}`,
            sub: tr("{buys} buys · {sells} sells", { buys: summary.buys, sells: summary.sells }),
          },
          { label: "Bought", value: formatUsd(summary.bought) },
          { label: "Sold", value: formatUsd(summary.sold) },
          { label: "Realized P&L", value: signedUsd(summary.pnl), tone: toneClass(summary.pnl) },
          {
            label: "Fees",
            value: formatUsd(summary.fees),
            sub:
              summary.bought + summary.sold > 0
                ? tr("{v}% of volume", { v: ((summary.fees / (summary.bought + summary.sold)) * 100).toFixed(2) })
                : undefined,
          },
        ].map((s) => (
          <div key={s.label}>
            <p className="text-[11px] text-subtle">{tr(s.label)}</p>
            <p className={`text-base font-semibold tabular-nums ${s.tone ?? "text-ink"}`}>{s.value}</p>
            {s.sub ? <p className="text-[11px] text-subtle">{s.sub}</p> : null}
          </div>
        ))}
      </section>

      {/* Trade log */}
      <div className={investingTableScrollWrap}>
        <table className={`stack-table w-full ${mode === "edit" ? "min-w-[1180px]" : "min-w-[860px]"} border-collapse text-left text-sm`}>
          <thead className="bg-sunken text-xs text-subtle">
            {mode === "view" ? (
              <tr>
                <th className="px-3 py-2 font-medium">{tr("Date")}</th>
                <th className="px-3 py-2 font-medium">{tr("Type")}</th>
                <th className="px-3 py-2 font-medium">{tr("Holding")}</th>
                <th className="px-3 py-2 font-medium">{tr("Category")}</th>
                <th className="px-3 py-2 text-right font-medium">{tr("Shares")}</th>
                <th className="px-3 py-2 text-right font-medium">{tr("Price")}</th>
                <th className="px-3 py-2 text-right font-medium">{tr("Amount (USD)")}</th>
                <th className="px-3 py-2 text-right font-medium">{tr("Realized P&L")}</th>
                <th className="px-3 py-2 text-right font-medium">{tr("Fee")}</th>
              </tr>
            ) : (
              <tr>
                <th className="w-[96px] px-3 py-2 font-medium">{tr("Type")}</th>
                <th className="w-[200px] px-3 py-2 font-medium">{tr("Name")}</th>
                <th className="w-[90px] px-3 py-2 font-medium">{tr("Ticker")}</th>
                <th className="w-[150px] px-3 py-2 font-medium">{tr("Category")}</th>
                <th className="w-[72px] px-3 py-2 font-medium">{tr("Count")}</th>
                <th className="w-[100px] px-3 py-2 font-medium">{tr("Price")}</th>
                <th className="w-[66px] px-3 py-2 font-medium">{tr("Currency")}</th>
                <th className="w-[100px] px-3 py-2 font-medium">{tr("Amount")}</th>
                <th className="w-[96px] px-3 py-2 font-medium">{tr("Gains/Losses")}</th>
                <th className="w-[90px] px-3 py-2 font-medium">{tr("Commission")}</th>
                <th className="w-[66px] px-3 py-2 font-medium">FX</th>
                <th className="w-[120px] px-3 py-2 font-medium">{tr("Date")}</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            )}
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan={colCount} className="px-3 py-8 text-center text-sm text-subtle">
                  {activities.length === 0 ? tr("No trades yet — press Add purchase to record one.") : tr("No trades match these filters.")}
                </td>
              </tr>
            ) : null}
            {shown.map(({ row }) => {
              const u = usd(row);
              const isSell = row.type === "sell";
              if (mode === "view") {
                return (
                  <tr key={row.id} className="border-t border-black/5 hover:bg-surface">
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums text-ink-2">{row.date || "—"}</td>
                    <td className="px-3 py-2">
                      <span
                        className={[
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          isSell ? "bg-amber-50 text-amber-800" : "bg-sky-50 text-sky-800",
                        ].join(" ")}
                      >
                        <span aria-hidden>{isSell ? "↑" : "↓"}</span>
                        {isSell ? tr("Sell") : tr("Buy")}
                      </span>
                    </td>
                    <td className="stack-title px-3 py-2">
                      <span className="font-semibold text-ink">{row.ticker || "—"}</span>
                      {row.name && row.name.toUpperCase() !== row.ticker.toUpperCase() ? (
                        <span className="block max-w-[220px] truncate text-[11px] text-subtle" title={row.name}>
                          {row.name}
                        </span>
                      ) : null}
                    </td>
                    <td className="max-w-[180px] truncate px-3 py-2 text-xs text-muted" title={row.category}>
                      {row.category || "—"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-ink-2">{row.count}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-ink-2">
                      {parseUsd(row.price).toLocaleString(locale, { maximumFractionDigits: 4 })}{" "}
                      <span className="text-[11px] text-subtle">{row.currency || "USD"}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-ink">
                      {formatUsd(u.amount)}
                      {row.currency && row.currency !== "USD" ? (
                        <span className="block text-[11px] text-subtle">
                          {parseUsd(row.amount).toLocaleString(locale)} {row.currency}
                        </span>
                      ) : null}
                    </td>
                    <td className={`whitespace-nowrap px-3 py-2 text-right font-medium tabular-nums ${isSell ? toneClass(u.pnl) : "text-subtle"}`}>
                      {isSell ? signedUsd(u.pnl) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-muted">{formatUsd(u.fee)}</td>
                  </tr>
                );
              }
              return (
                <tr key={row.id} className="border-t border-black/5 align-top">
                  <td className="px-2 py-2">
                    <select
                      value={row.type}
                      onChange={(e) => updateActivity(row.id, { type: e.target.value as "buy" | "sell" })}
                      className={inputBaseClasses()}
                      aria-label={tr("Type")}
                    >
                      <option value="buy">{tr("Buy")}</option>
                      <option value="sell">{tr("Sell")}</option>
                    </select>
                  </td>
                  <td className="stack-title px-2 py-2">
                    <input value={row.name} onChange={(e) => updateActivity(row.id, { name: e.target.value })} className={inputBaseClasses()} placeholder={tr("Company")} />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      value={row.ticker}
                      onChange={(e) => updateActivity(row.id, { ticker: e.target.value.toUpperCase() })}
                      className={`${inputBaseClasses()} ${row.ticker.trim() ? "" : "border-amber-300"}`}
                      placeholder="AAPL"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input value={row.category} onChange={(e) => updateActivity(row.id, { category: e.target.value })} className={inputBaseClasses()} placeholder="ETF / Banks / ..." />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      value={String(row.count)}
                      onChange={(e) => updateActivity(row.id, { count: Number(e.target.value.replace(",", ".")) || 0 })}
                      className={inputBaseClasses()}
                      inputMode="decimal"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input value={row.price} onChange={(e) => updateActivity(row.id, { price: e.target.value })} className={inputBaseClasses()} inputMode="decimal" />
                  </td>
                  <td className="px-2 py-2">
                    <input value={row.currency} onChange={(e) => updateActivity(row.id, { currency: e.target.value.toUpperCase() })} className={inputBaseClasses()} placeholder="USD" />
                  </td>
                  <td className="px-2 py-2">
                    <input value={row.amount} onChange={(e) => updateActivity(row.id, { amount: e.target.value })} className={inputBaseClasses()} inputMode="decimal" />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      value={row.gains_losses}
                      onChange={(e) => updateActivity(row.id, { gains_losses: e.target.value })}
                      className={inputBaseClasses()}
                      inputMode="decimal"
                      placeholder="0"
                      disabled={!isSell}
                      title={isSell ? undefined : tr("Only sales have realized gains/losses")}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input value={row.commission} onChange={(e) => updateActivity(row.id, { commission: e.target.value })} className={inputBaseClasses()} inputMode="decimal" />
                  </td>
                  <td className="px-2 py-2">
                    <div className="w-full rounded-lg border border-black/10 bg-surface px-2 py-1.5 text-sm tabular-nums text-muted">
                      {(Number(row.fx_rate_to_usd ?? "1") || 1).toFixed(row.currency && row.currency !== "USD" ? 4 : 1)}
                    </div>
                  </td>
                  <td className="px-2 py-2">
                    <input
                      value={row.date}
                      onChange={(e) => updateActivity(row.id, { date: e.target.value })}
                      className={`${inputBaseClasses()} ${parseInvestingDateMs(row.date) == null ? "border-amber-300" : ""}`}
                      placeholder="dd.mm.yyyy"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <button type="button" onClick={() => deleteActivity(row.id)} className={investingToolbarBtn}>
                      {tr("Delete")}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          {/* At the bottom of a long log, the totals of what the filters keep (all of it, not just the rows drawn). */}
          {mode === "view" && visible.length > 1 ? (
            <tfoot className="border-t border-black/10 bg-sunken text-sm font-semibold tabular-nums">
              <tr>
                <td colSpan={6} className="stack-title px-3 py-2 text-ink">
                  {isFiltered ? tr("Total, {n} shown", { n: visible.length }) : tr("Total, {n} trades", { n: visible.length })}
                </td>
                {/* Buys and sales in one sum would mean nothing: the card above splits them. */}
                <td aria-hidden className="max-sm:hidden" />
                <td data-label={tr("Realized P&L")} className={`px-3 py-2 text-right ${toneClass(summary.pnl)}`}>
                  {signedUsd(summary.pnl)}
                </td>
                <td data-label={tr("Fee")} className="px-3 py-2 text-right text-ink">
                  {formatUsd(summary.fees)}
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      {shown.length < visible.length ? (
        <div className="-mt-2 flex items-center justify-center gap-3">
          <button type="button" onClick={() => setMore({ key: listKey, n: limit + PAGE })} className={investingToolbarBtn}>
            {tr("Show more")}
          </button>
          <span className="text-xs tabular-nums text-subtle">{tr("{shown} of {total}", { shown: shown.length, total: visible.length })}</span>
        </div>
      ) : null}
      {mode === "edit" ? (
        <p className="-mt-2 text-[11px] text-subtle">
          {tr("Amber border = missing ticker or a date that isn’t DD.MM.YYYY. Rows still being filled in stay visible whatever the filters.")}
        </p>
      ) : null}

      {/* By ticker */}
      <section className={investingSubsectionStack}>
        <InvestingSubsectionHeader title={tr("By ticker ({n})", { n: byTicker.length })} isOpen={isTickersOpen} onToggle={() => setTickersOpen((v) => !v)} />
        {isTickersOpen ? (
          <div className={investingTableScrollWrap}>
            <table className="stack-table w-full min-w-[760px] border-collapse text-left text-sm tabular-nums">
              <thead className="bg-sunken text-xs text-subtle">
                <tr>
                  <th className="px-3 py-2 font-medium">{tr("Ticker")}</th>
                  <th className="px-3 py-2 text-right font-medium">{tr("Buys / Sells")}</th>
                  <th className="px-3 py-2 text-right font-medium">{tr("Bought")}</th>
                  <th className="px-3 py-2 text-right font-medium">{tr("Sold")}</th>
                  <th className="px-3 py-2 text-right font-medium">{tr("Realized P&L")}</th>
                  <th className="px-3 py-2 text-right font-medium">{tr("Fees")}</th>
                  <th className="px-3 py-2 text-right font-medium">{tr("Last trade")}</th>
                </tr>
              </thead>
              <tbody>
                {byTicker.map((r) => (
                  <tr
                    key={r.ticker}
                    className="cursor-pointer border-t border-black/5 hover:bg-surface"
                    onClick={() => {
                      setSearch(r.ticker);
                      setTypeFilter("all");
                      setYearFilter("all");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    title={tr("Show this ticker’s trades")}
                  >
                    <td className="px-3 py-2">
                      <span className="font-semibold text-ink">{r.ticker}</span>{" "}
                      <span className="text-[11px] text-subtle">{r.name !== r.ticker ? r.name : ""}</span>
                    </td>
                    <td className="px-3 py-2 text-right text-ink-2">
                      {r.buys} / {r.sells}
                    </td>
                    <td className="px-3 py-2 text-right text-ink-2">{formatUsd(r.bought)}</td>
                    <td className="px-3 py-2 text-right text-ink-2">{r.sold > 0 ? formatUsd(r.sold) : "—"}</td>
                    <td className={`px-3 py-2 text-right font-medium ${r.sells ? toneClass(r.pnl) : "text-subtle"}`}>
                      {r.sells ? signedUsd(r.pnl) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right text-muted">{formatUsd(r.fees)}</td>
                    <td className="px-3 py-2 text-right text-muted">
                      {r.last == null ? "—" : new Date(r.last).toLocaleDateString(locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {/* Yearly totals */}
      <section className={investingSubsectionStack}>
        <InvestingSubsectionHeader title="Yearly totals" isOpen={isYearlyOpen} onToggle={() => setYearlyOpen((v) => !v)} />
        {isYearlyOpen ? (
          <div className={investingTableScrollWrap}>
            <table className="stack-table w-full min-w-[760px] border-collapse text-left text-sm tabular-nums">
              <thead className="bg-sunken text-xs text-subtle">
                <tr>
                  <th className="px-3 py-2 font-medium">{tr("Year")}</th>
                  <th className="px-3 py-2 text-right font-medium">{tr("Purchases")}</th>
                  <th className="px-3 py-2 text-right font-medium">{tr("Purchase fees")}</th>
                  <th className="px-3 py-2 text-right font-medium">{tr("Sales")}</th>
                  <th className="px-3 py-2 text-right font-medium">{tr("Sale fees")}</th>
                  <th className="px-3 py-2 text-right font-medium">{tr("Realized P&L")}</th>
                  <th className="px-3 py-2 text-right font-medium" title={tr("Sales − purchases − fees + realized P&L")}>
                    {tr("Net cash flow")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {activitiesSummary.map((row) => (
                  <tr key={row.year} className="border-t border-black/5">
                    <td className="px-3 py-2 font-semibold text-ink-soft">{row.year}</td>
                    <td className="px-3 py-2 text-right">{formatUsd(parseUsd(row.purchases_amount))}</td>
                    <td className="px-3 py-2 text-right text-muted">{formatUsd(parseUsd(row.purchases_commission))}</td>
                    <td className="px-3 py-2 text-right">{formatUsd(parseUsd(row.sales_amount))}</td>
                    <td className="px-3 py-2 text-right text-muted">{formatUsd(parseUsd(row.sales_commission))}</td>
                    <td className={`px-3 py-2 text-right font-medium ${toneClass(parseUsd(row.sales_pnl))}`}>
                      {signedUsd(parseUsd(row.sales_pnl))}
                    </td>
                    <td className={`px-3 py-2 text-right ${toneClass(parseUsd(row.net_cash_flow))}`}>
                      {signedUsd(parseUsd(row.net_cash_flow))}
                    </td>
                  </tr>
                ))}
                {activitiesSummary.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-4 text-center text-xs text-subtle">
                      {tr("No yearly data yet.")}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}
