"use client";

import { useMemo } from "react";
import { CollapsibleCard } from "@/features/investing/dashboard/widgets";
import { parseCryptoAmount } from "@/features/investing/crypto-format";
import {
  input,
  newId,
  uahFormat,
  type Edit,
  type TotalData,
} from "@/features/investing/total/shared";
import { investingTableScrollWrap, investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { useLocale, useT } from "@/lib/i18n";

/** Spent by year: figures typed in by hand, one row a year, in hryvnias. */
export function ExpensesCard({ mode, data, nowMonth, edit }: { mode: "view" | "edit"; data: TotalData; nowMonth: string; edit: Edit }) {
  const tr = useT();
  const locale = useLocale();
  const formatUah = useMemo(() => uahFormat(locale), [locale]);
  return (
  <CollapsibleCard
    id="total-expenses"
    title="Spent by year"
    hint={mode === "edit" ? tr("Type what you spent in each year, in hryvnias. Save to keep it.") : tr("Switch to Edit to add a year or change a figure.")}
    right={
      mode === "edit" ? (
        <button
          type="button"
          onClick={() =>
            edit((d) => {
              const latest = d.expenses.reduce((y, e) => Math.max(y, e.year), 0);
              return { ...d, expenses: [...d.expenses, { id: newId(), year: latest ? latest + 1 : Number(nowMonth.slice(0, 4)), amount_uah: 0 }] };
            })
          }
          className={investingToolbarBtn}
        >
          {tr("Add year")}
        </button>
      ) : null
    }
  >
    {data.expenses.length === 0 ? (
      <p className="mt-4 text-sm text-subtle">{tr("No years yet — switch to Edit and press Add year.")}</p>
    ) : (
      <div className={`${investingTableScrollWrap} mt-4`}>
        <table className="w-full border-collapse text-left text-sm tabular-nums">
          <thead className="bg-sunken text-xs text-subtle">
            <tr>
              <th className="px-3 py-2 font-medium">{tr("Year")}</th>
              <th className="px-3 py-2 text-right font-medium">{tr("Spent")}</th>
              {mode === "edit" ? <th className="px-3 py-2" /> : null}
            </tr>
          </thead>
          <tbody>
            {(mode === "edit" ? data.expenses : [...data.expenses].sort((a, b) => a.year - b.year)).map((e) => (
              <tr key={e.id} className="border-t border-black/5">
                <td className="px-3 py-2 font-medium text-ink">
                  {mode === "edit" ? (
                    <input
                      type="number"
                      min={1900}
                      max={2200}
                      value={e.year || ""}
                      onChange={(ev) => edit((d) => ({ ...d, expenses: d.expenses.map((x) => (x.id === e.id ? { ...x, year: Number(ev.target.value) || 0 } : x)) }))}
                      aria-label={tr("Year")}
                      className={`${input} w-[100px]`}
                    />
                  ) : (
                    e.year
                  )}
                </td>
                <td className="px-3 py-2 text-right text-ink">
                  {mode === "edit" ? (
                    <input
                      defaultValue={e.amount_uah ? String(e.amount_uah) : ""}
                      onChange={(ev) =>
                        edit((d) => ({ ...d, expenses: d.expenses.map((x) => (x.id === e.id ? { ...x, amount_uah: Math.max(0, parseCryptoAmount(ev.target.value)) } : x)) }))
                      }
                      placeholder="0"
                      inputMode="decimal"
                      aria-label={tr("Spent in {year}", { year: e.year })}
                      className={`${input} ml-auto w-[150px] text-right`}
                    />
                  ) : (
                    formatUah(e.amount_uah)
                  )}
                </td>
                {mode === "edit" ? (
                  <td className="px-2 py-2 text-right">
                    <button type="button" onClick={() => edit((d) => ({ ...d, expenses: d.expenses.filter((x) => x.id !== e.id) }))} className={investingToolbarBtn}>
                      {tr("Delete")}
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
    {mode === "edit" && new Set(data.expenses.map((e) => e.year)).size < data.expenses.length ? (
      <p className="mt-2 text-xs text-rose-700">{tr("A year appears twice: only the last row of it is kept when you save.")}</p>
    ) : null}
  </CollapsibleCard>
  );
}
