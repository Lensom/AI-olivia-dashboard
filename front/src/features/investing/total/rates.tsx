"use client";

import { CollapsibleCard } from "@/features/investing/dashboard/widgets";
import {
  type Edit,
  type TotalData,
} from "@/features/investing/total/shared";
import { useT } from "@/lib/i18n";

/** The NBU rate of each currency the typed accounts use, and your override of it. */
export function RatesCard({ mode, data, rates, usedCurrencies, edit }: { mode: "view" | "edit"; data: TotalData; rates: { to_usd: Record<string, number>; date: string | null } | null; usedCurrencies: string[]; edit: Edit }) {
  const tr = useT();
  return (
  <CollapsibleCard
    id="total-rates"
    title="Exchange rates"
    hint={
      <>
        {rates?.date ? tr("Official NBU rates for {date}.", { date: rates.date }) : tr("Official NBU rates.")}{" "}
        {tr("Override one only if you need a different rate.")}
      </>
    }
  >
    <table className="mt-3 w-full text-sm tabular-nums">
      <tbody>
        {usedCurrencies.map((c) => {
          const official = rates?.to_usd[c];
          const override = data.rate_overrides[c];
          const used = override ?? official;
          return (
            <tr key={c} className="border-t border-black/5">
              <td className="py-1.5 font-medium text-ink">{c}</td>
              <td className="py-1.5 text-right text-ink-2">
                {used ? (used >= 1 ? `1 ${c} = $${used.toFixed(4)}` : `$1 = ${(1 / used).toFixed(2)} ${c}`) : "—"}
                {override != null ? <span className="ml-1 text-[11px] text-amber-700">{tr("override")}</span> : null}
              </td>
              {mode === "edit" ? (
                <td className="py-1.5 pl-2 text-right">
                  <input
                    value={override != null ? String(override) : ""}
                    onChange={(e) => {
                      const v = Number(e.target.value.replace(",", "."));
                      edit((d) => {
                        const next = { ...d.rate_overrides };
                        if (e.target.value.trim() && v > 0) next[c] = v;
                        else delete next[c];
                        return { ...d, rate_overrides: next };
                      });
                    }}
                    className="w-28 rounded border border-black/10 px-1.5 py-0.5 text-right text-xs"
                    placeholder={official ? official.toFixed(4) : tr("USD per 1")}
                    aria-label={tr("{c} override, USD per 1", { c })}
                  />
                </td>
              ) : null}
            </tr>
          );
        })}
      </tbody>
    </table>
    {mode === "edit" ? <p className="mt-2 text-[11px] text-subtle">{tr("Override = USD per 1 unit. Leave empty to use NBU.")}</p> : null}
  </CollapsibleCard>
  );
}
