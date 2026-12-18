"use client";

import { useMemo } from "react";
import { MonthlyTotalChart, type MonthlyTotalPoint } from "@/features/investing/charts/monthly-total-chart";
import { CollapsibleCard } from "@/features/investing/dashboard/widgets";
import { parseCryptoAmount } from "@/features/investing/crypto-format";
import { formatUsd } from "@/features/investing/format";
import { yearEndRows } from "@/features/investing/total-stats";
import {
  input,
  newId,
  signedPct,
  signedUsd,
  tone,
  useMonthLabel,
  type Edit,
  type Month,
  type TotalData,
} from "@/features/investing/total/shared";
import { investingTableScrollWrap, investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { useT } from "@/lib/i18n";

/** Net worth by month: the chart, every recorded month with its change, and each year's last month. */
export function HistoryCard({ mode, data, months, nowMonth, edit }: { mode: "view" | "edit"; data: TotalData; months: Month[]; nowMonth: string; edit: Edit }) {
  const tr = useT();
  const monthLabel = useMonthLabel();
  const chart = useMemo<MonthlyTotalPoint[]>(
    () =>
      months.map((m, i) => ({
        key: m.id,
        label: monthLabel(m.month, true),
        value: m.total_usd,
        change: i > 0 ? m.total_usd - months[i - 1]!.total_usd : null,
      })),
    [months, monthLabel],
  );
  const yearEnds = useMemo(() => yearEndRows(months), [months]);
  return (
  <CollapsibleCard
    id="total-history"
    title="Net worth by month"
    hint={tr("Use “Record {month}” once a month; it stores today’s net worth with its breakdown.", { month: monthLabel(nowMonth) })}
    right={
      mode === "edit" ? (
        <button
          type="button"
          onClick={() => edit((d) => ({ ...d, months: [...d.months, { id: newId(), month: "", total_usd: 0, breakdown: {} }] }))}
          className={investingToolbarBtn}
        >
          {tr("Add month")}
        </button>
      ) : null
    }
  >
    {chart.length > 0 ? (
      <div className="mt-3">
        <MonthlyTotalChart data={chart} />
      </div>
    ) : (
      <p className="mt-4 text-sm text-subtle">{tr("No months yet — press Record to add this month.")}</p>
    )}

    <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
      <div className={`${investingTableScrollWrap} max-h-[420px] overflow-y-auto`}>
        <table className={`${mode === "edit" ? "stack-table" : ""} w-full border-collapse text-left text-sm tabular-nums sm:min-w-[460px]`}>
          <thead className="sticky top-0 bg-sunken text-xs text-subtle">
            <tr>
              <th className="px-3 py-2 font-medium">{tr("Month")}</th>
              <th className="px-3 py-2 text-right font-medium">{tr("Total")}</th>
              <th className="px-3 py-2 text-right font-medium">{tr("Change")}</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {(mode === "edit" ? data.months : [...months].reverse()).map((m) => {
              const idx = months.findIndex((x) => x.id === m.id);
              const prev = idx > 0 ? months[idx - 1] : undefined;
              const change = prev ? m.total_usd - prev.total_usd : null;
              return (
                <tr key={m.id} className="border-t border-black/5">
                  <td className="px-3 py-2 text-ink">
                    {mode === "edit" ? (
                      <input
                        type="month"
                        value={m.month}
                        onChange={(e) => edit((d) => ({ ...d, months: d.months.map((x) => (x.id === m.id ? { ...x, month: e.target.value } : x)) }))}
                        className={`${input} w-[150px]`}
                      />
                    ) : (
                      <>
                        {monthLabel(m.month)}
                        {Object.keys(m.breakdown).length ? <span className="ml-1.5 text-[10px] text-subtle" title={tr("Recorded from the page with a breakdown")}>●</span> : null}
                      </>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right text-ink">
                    {mode === "edit" ? (
                      <input
                        value={String(m.total_usd)}
                        onChange={(e) =>
                          edit((d) => ({ ...d, months: d.months.map((x) => (x.id === m.id ? { ...x, total_usd: parseCryptoAmount(e.target.value) } : x)) }))
                        }
                        className={`${input} w-[120px] text-right`}
                        inputMode="decimal"
                      />
                    ) : (
                      formatUsd(m.total_usd)
                    )}
                  </td>
                  <td className={`px-3 py-2 text-right ${tone(change)}`}>{change == null ? "—" : signedUsd(change)}</td>
                  <td className="px-2 py-2 text-right">
                    {mode === "edit" ? (
                      <button type="button" onClick={() => edit((d) => ({ ...d, months: d.months.filter((x) => x.id !== m.id) }))} className={investingToolbarBtn}>
                        {tr("Delete")}
                      </button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className={investingTableScrollWrap}>
        <table className="w-full border-collapse text-left text-sm tabular-nums">
          <thead className="bg-sunken text-xs text-subtle">
            <tr>
              <th className="px-3 py-2 font-medium">{tr("Year")}</th>
              <th className="px-3 py-2 text-right font-medium">{tr("Year-end")}</th>
              <th className="px-3 py-2 text-right font-medium">{tr("Change")}</th>
            </tr>
          </thead>
          <tbody>
            {yearEnds.map((y) => (
              <tr key={y.year} className="border-t border-black/5">
                <td className="px-3 py-2 font-medium text-ink">
                  {y.year}
                  {y.m.month.slice(5) !== "12" ? <span className="ml-1 text-[11px] font-normal text-subtle">({tr("to {month}", { month: monthLabel(y.m.month, true) })})</span> : null}
                </td>
                <td className="px-3 py-2 text-right text-ink">{formatUsd(y.m.total_usd)}</td>
                <td className={`px-3 py-2 text-right ${tone(y.change)}`}>
                  {y.change == null ? "—" : `${signedUsd(y.change)} (${signedPct(y.changePct)})`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  </CollapsibleCard>
  );
}
