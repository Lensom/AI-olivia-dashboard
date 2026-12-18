"use client";

import { AlertIcon, inlineIcon } from "@/components/layout/icons";
import { CollapsibleCard } from "@/features/investing/dashboard/widgets";
import { formatUsd } from "@/features/investing/format";
import type { TotalSums } from "@/features/investing/total-stats";
import {
  GROUPS,
  type Edit,
  type TotalData,
} from "@/features/investing/total/shared";
import { useT } from "@/lib/i18n";

/** Stocks, savings and crypto as shares of assets against their goals, and the group furthest below its goal. */
export function MixCard({ mode, data, sums, edit }: { mode: "view" | "edit"; data: TotalData; sums: TotalSums; edit: Edit }) {
  const tr = useT();
  const goalsSum = GROUPS.reduce((a, g) => a + (data.goals[g.key] ?? 0), 0);
  const underweight = [...GROUPS]
    .map((g) => ({ g, gap: (data.goals[g.key] ?? 0) - (sums.assets > 0 ? (sums.by[g.key]! / sums.assets) * 100 : 0) }))
    .sort((a, b) => b.gap - a.gap)[0];
  return (
  <CollapsibleCard id="total-mix" title="Mix vs goal">
    <div className="mt-3 space-y-3">
      {GROUPS.map((g) => {
        const pct = sums.assets > 0 ? (sums.by[g.key]! / sums.assets) * 100 : 0;
        const goal = data.goals[g.key] ?? 0;
        return (
          <div key={g.key}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="inline-flex items-center gap-1.5 text-ink-soft">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: g.color }} />
                {tr(g.label)}
              </span>
              <span className="text-xs tabular-nums text-muted">
                <span className="font-semibold text-ink">{pct.toFixed(1)}%</span> · {formatUsd(sums.by[g.key]!)} ·{" "}
                {mode === "edit" ? (
                  <input
                    value={String(goal)}
                    onChange={(e) => edit((d) => ({ ...d, goals: { ...d.goals, [g.key]: Number(e.target.value.replace(",", ".")) || 0 } }))}
                    className="w-12 rounded border border-black/10 px-1 text-right"
                    inputMode="decimal"
                    aria-label={tr("{group} goal %", { group: tr(g.label) })}
                  />
                ) : (
                  goal
                )}
                % {tr("goal")}
              </span>
            </div>
            <div className="relative mt-1 h-2 rounded-full bg-black/5">
              <div className="h-2 rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: g.color }} />
              <div className="absolute -top-1 h-4 w-0.5 bg-ink" style={{ left: `${Math.min(100, goal)}%` }} title={tr("Goal {v}%", { v: goal })} />
            </div>
          </div>
        );
      })}
    </div>
    {Math.abs(goalsSum - 100) > 0.5 ? (
      <p className="mt-3 text-xs text-amber-800"><AlertIcon className={`${inlineIcon} mr-1`} />{tr("Goals add up to {v}%, not 100%.", { v: goalsSum })}</p>
    ) : underweight && underweight.gap > 1 ? (
      <p className="mt-3 text-xs text-ink-2">
        {tr("Furthest below goal: {group} by {pp} pp — reaching {goal}% would take about {v} more at today’s total.", {
          group: tr(underweight.g.label),
          pp: underweight.gap.toFixed(1),
          goal: data.goals[underweight.g.key] ?? 0,
          v: formatUsd(Math.max(0, ((data.goals[underweight.g.key] ?? 0) / 100) * sums.assets - sums.by[underweight.g.key]!)),
        })}
      </p>
    ) : (
      <p className="mt-3 text-xs text-emerald-800">✓ {tr("Within 1 pp of every goal.")}</p>
    )}
  </CollapsibleCard>
  );
}
