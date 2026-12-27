"use client";

/*
 * Investing → Total: net worth in one number, from live stocks and crypto plus accounts typed in any currency,
 * recorded once a month. The cards live in features/investing/total/, the sums in total-stats.ts; this page loads
 * and saves the document and holds the headline and toolbar.
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseCryptoAmount } from "@/features/investing/crypto-format";
import { formatUsd, parseUsd } from "@/features/investing/format";
import { AccountsCard } from "@/features/investing/total/accounts";
import { ExpensesCard } from "@/features/investing/total/expenses";
import { HistoryCard } from "@/features/investing/total/history";
import { MixCard } from "@/features/investing/total/mix";
import { RatesCard } from "@/features/investing/total/rates";
import { card, freshStart, newId, signedPct, signedUsd, tone, useMonthLabel, type TotalData } from "@/features/investing/total/shared";
import { accountUsd, comparisonMonths, recordableMonths, totalSums } from "@/features/investing/total-stats";
import {
  investingMetaBadge,
  investingPageStack,
  investingPrimarySaveActive,
  investingPrimarySaveDisabled,
  investingToolbarBtn,
  scrollRow,
} from "@/features/investing/ui/investing-classes";
import { apiFetch } from "@/lib/api";
import { useLocale, useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";
import { useBroker } from "@/state/broker-store";
import { useCrypto } from "@/state/crypto-store";
import { useInvesting } from "@/state/investing-store";
import { NetWorthSkeleton } from "@/components/skeletons/investing";

export default function InvestingTotalPage() {
  const { token } = useAuth();
  const { holdings } = useInvesting();
  const { holdings: cryptoHoldings } = useCrypto();
  const { cashUsd: brokerCashUsd } = useBroker();
  const tr = useT();
  const locale = useLocale();
  const monthLabel = useMonthLabel();

  const [data, setData] = useState<TotalData | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [isPrefilled, setPrefilled] = useState(false);
  const [isDirty, setDirty] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [mode, setMode] = useState<"view" | "edit">("view");
  const [rates, setRates] = useState<{ to_usd: Record<string, number>; date: string | null } | null>(null);
  const [nowMonth] = useState(() => new Date().toISOString().slice(0, 7));
  // What's on screen now, so a save that finishes after you typed more doesn't replace those edits.
  const latest = useRef<TotalData | null>(null);
  useEffect(() => {
    latest.current = data;
  }, [data]);

  useEffect(() => {
    if (!token) return;
    apiFetch<TotalData & { updated_at: string | null }>("/investing/total", { token })
      .then((res) => {
        if (!res.updated_at) {
          setData(freshStart());
          setPrefilled(true);
          setDirty(true);
        } else {
          setData({ accounts: res.accounts, expenses: res.expenses ?? [], goals: res.goals, months: res.months, rate_overrides: res.rate_overrides });
        }
        setUpdatedAt(res.updated_at);
      })
      .catch(() => setSaveError("Couldn’t load your totals."));
    apiFetch<{ to_usd: Record<string, number>; date: string | null }>("/investing/rates", { token })
      .then(setRates)
      .catch(() => setRates({ to_usd: { USD: 1 }, date: null }));
  }, [token]);

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  const edit = useCallback((fn: (d: TotalData) => TotalData) => {
    setData((d) => (d ? fn(d) : d));
    setDirty(true);
  }, []);

  async function save() {
    if (!token || !data) return;
    if (data.expenses.some((e) => !Number.isInteger(e.year) || e.year < 1900 || e.year > 2200)) {
      setSaveError("Fix the years in Spent by year: each is a year from 1900 to 2200.");
      return;
    }
    const sent = data;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await apiFetch<TotalData & { updated_at: string | null }>("/investing/total", {
        token,
        method: "PUT",
        body: JSON.stringify(data),
      });
      setUpdatedAt(res.updated_at);
      setPrefilled(false);
      // Edited again while saving: keep those edits on screen and unsaved.
      if (latest.current === sent) {
        setData({ accounts: res.accounts, expenses: res.expenses ?? [], goals: res.goals, months: res.months, rate_overrides: res.rate_overrides });
        setDirty(false);
      }
    } catch {
      setSaveError("Couldn’t save — try again.");
    } finally {
      setSaving(false);
    }
  }

  // ---- Live values ----
  // The live Stocks account is the whole broker account: positions plus uninvested cash.
  const stocksValue = useMemo(
    () => holdings.reduce((a, h) => a + parseUsd(h.marketValue), 0) + brokerCashUsd,
    [holdings, brokerCashUsd],
  );
  const cryptoValue = useMemo(
    () => cryptoHoldings.reduce((a, h) => a + parseCryptoAmount(String(h.valueUsd ?? "")), 0),
    [cryptoHoldings],
  );

  const rateFor = useCallback(
    (cur: string): number | null => {
      const c = cur.trim().toUpperCase() || "USD";
      return data?.rate_overrides[c] ?? rates?.to_usd[c] ?? (c === "USD" ? 1 : null);
    },
    [data, rates],
  );

  const rows = useMemo(() => {
    return (data?.accounts ?? []).map((a) => ({ a, ...accountUsd(a, { stocks: stocksValue, crypto: cryptoValue }, rateFor) }));
  }, [data, stocksValue, cryptoValue, rateFor]);

  const sums = useMemo(() => totalSums(rows.map((r) => ({ category: r.a.category, usd: r.usd }))), [rows]);

  // ---- History ----
  const months = useMemo(() => [...(data?.months ?? [])].sort((a, b) => a.month.localeCompare(b.month)), [data]);
  const { last, lastDec, yearAgo } = comparisonMonths(months, nowMonth);
  const recordable = useMemo(() => recordableMonths(months, nowMonth), [months, nowMonth]);
  const [recordPick, setRecordPick] = useState<string | null>(null);
  // Default: the earliest skipped month, else this one.
  const recordTarget = recordPick && recordable.includes(recordPick) ? recordPick : recordable[0]!;
  const targetRecorded = months.find((m) => m.month === recordTarget);

  function recordMonth() {
    edit((d) => ({
      ...d,
      months: [
        ...d.months.filter((m) => m.month !== recordTarget),
        {
          id: targetRecorded?.id ?? newId(),
          month: recordTarget,
          total_usd: Math.round(sums.net * 100) / 100,
          breakdown: Object.fromEntries(Object.entries(sums.by).map(([k, v]) => [k, Math.round(v * 100) / 100])),
        },
      ],
    }));
  }

  if (!data) {
    return (
      <div className={investingPageStack}>
        {saveError ? <p className="text-sm text-rose-700">{tr(saveError)}</p> : <NetWorthSkeleton />}
      </div>
    );
  }

  const usedCurrencies = [...new Set(rows.filter((r) => !r.live).map((r) => r.a.currency.trim().toUpperCase() || "USD"))].filter(
    (c) => c !== "USD",
  );

  return (
    <div className={investingPageStack}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-ink">{tr("Net worth")}</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">
            {tr("Everything you own in one number: stocks and crypto live from the app, bank accounts and cash in any currency at official NBU rates, minus debts. Record it once a month to build your history.")}
          </p>
        </div>
        <Link href="/investing" className={investingToolbarBtn}>
          {tr("Back to Investing")}
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={scrollRow}>
          <span className={investingMetaBadge}>{updatedAt ? tr("Saved {when}", { when: new Date(updatedAt).toLocaleString(locale) }) : tr("Not saved yet")}</span>
          <span className={investingMetaBadge}>
            {tr("Rates: NBU {date}", { date: rates?.date ?? "…" })}
            {Object.keys(data.rate_overrides).length ? ` · ${tr("with your overrides")}` : ""}
          </span>
        </div>
        <div className={scrollRow}>
          {recordable.length > 1 ? (
            <select
              value={recordTarget}
              onChange={(e) => setRecordPick(e.target.value)}
              className="rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs text-ink-2"
              aria-label={tr("Month to record")}
            >
              {recordable.map((ym) => (
                <option key={ym} value={ym}>
                  {monthLabel(ym)}
                </option>
              ))}
            </select>
          ) : null}
          <button
            type="button"
            onClick={recordMonth}
            className={investingToolbarBtn}
            title={tr("Store today’s net worth as this month’s total")}
          >
            {targetRecorded ? tr("Update {month}", { month: monthLabel(recordTarget) }) : tr("Record {month}", { month: monthLabel(recordTarget) })}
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
          <button
            type="button"
            onClick={() => void save()}
            disabled={!isDirty || isSaving}
            className={!isDirty || isSaving ? investingPrimarySaveDisabled : investingPrimarySaveActive}
          >
            {isSaving ? tr("Saving…") : tr("Save")}
          </button>
        </div>
      </div>

      {isPrefilled ? (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          {tr("A starting point: Stocks and Crypto are live from the app. Add your bank accounts and cash (Edit), then press Save.")}
        </div>
      ) : isDirty ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <span aria-hidden>●</span> {tr("Unsaved changes — press Save to keep them.")}
        </div>
      ) : null}
      {saveError ? <p className="text-sm text-rose-700">{tr(saveError)}</p> : null}

      {/* Headline */}
      {/* Phones: net worth and the 12-month change full width, the month and year changes side by side. */}
      <section className="grid grid-cols-2 gap-3 [&>*]:min-w-0 sm:gap-4 xl:grid-cols-4">
        <article className={`${card} col-span-2 sm:col-span-1`}>
          <p className="text-xs text-subtle">{tr("Net worth")}</p>
          <p className="mt-1.5 text-3xl font-semibold tabular-nums text-ink">{formatUsd(sums.net)}</p>
          <p className="mt-1 text-xs text-muted">
            {tr("Assets {v}", { v: formatUsd(sums.assets) })}
            {sums.by.owed_to_me || sums.by.i_owe ? ` · ${tr("debts {v}", { v: signedUsd(sums.by.owed_to_me - sums.by.i_owe) })}` : ""}
          </p>
        </article>
        {[
          { label: tr("Since last month"), base: last, hint: last ? tr("vs {month}", { month: monthLabel(last.month) }) : tr("No earlier month") },
          { label: tr("This year"), base: lastDec, hint: lastDec ? tr("vs {month}", { month: monthLabel(lastDec.month) }) : tr("No year-end month") },
          { label: tr("Last 12 months"), base: yearAgo, hint: yearAgo ? tr("vs {month}", { month: monthLabel(yearAgo.month) }) : tr("Less than a year of history") },
        ].map(({ label, base, hint }) => {
          const diff = base ? sums.net - base.total_usd : null;
          return (
            <article key={label} className={`${card} ${label === tr("Last 12 months") ? "col-span-2 sm:col-span-1" : ""}`}>
              <p className="text-xs text-subtle">{label}</p>
              <p className={`mt-1.5 text-xl font-semibold tabular-nums ${tone(diff)}`}>{diff == null ? "—" : signedUsd(diff)}</p>
              <p className="mt-1 text-xs text-muted">
                {diff != null && base!.total_usd > 0 ? (
                  <span className={`font-semibold ${tone(diff)}`}>{signedPct((diff / base!.total_usd) * 100)} </span>
                ) : null}
                {hint}
              </p>
            </article>
          );
        })}
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] [&>*]:min-w-0">
        <AccountsCard mode={mode} rows={rows} sums={sums} brokerCashUsd={brokerCashUsd} edit={edit} />
        <div className="space-y-4">
          <MixCard mode={mode} data={data} sums={sums} edit={edit} />
          <RatesCard mode={mode} data={data} rates={rates} usedCurrencies={usedCurrencies} edit={edit} />
          <ExpensesCard mode={mode} data={data} nowMonth={nowMonth} edit={edit} />
        </div>
      </section>

      <HistoryCard mode={mode} data={data} months={months} nowMonth={nowMonth} edit={edit} />
    </div>
  );
}
