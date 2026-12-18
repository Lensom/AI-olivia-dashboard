"use client";

import { AlertIcon, inlineIcon } from "@/components/layout/icons";
import Link from "next/link";
import { CollapsibleCard } from "@/features/investing/dashboard/widgets";
import { parseCryptoAmount } from "@/features/investing/crypto-format";
import { formatUsd } from "@/features/investing/format";
import type { TotalAccount, TotalSums } from "@/features/investing/total-stats";
import {
  CATEGORY_LABEL,
  CURRENCIES,
  CURRENCY_SIGN,
  input,
  newId,
  type Category,
  type Edit,
  type Source,
} from "@/features/investing/total/shared";
import { investingTableScrollWrap, investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { useLocale, useT } from "@/lib/i18n";

/** An account with its value in dollars, as accountUsd works it out. */
export type AccountRow = { a: TotalAccount; usd: number; live: boolean; missingRate: boolean };

/** The accounts: typed balances in any currency and the live Stocks and Crypto ones, with their share of assets. */
export function AccountsCard({ mode, rows, sums, brokerCashUsd, edit }: { mode: "view" | "edit"; rows: AccountRow[]; sums: TotalSums; brokerCashUsd: number; edit: Edit }) {
  const tr = useT();
  const locale = useLocale();
  return (
  <CollapsibleCard
    id="total-accounts"
    title="Accounts"
    right={
      mode === "edit" ? (
        <button
          type="button"
          onClick={() =>
            edit((d) => ({
              ...d,
              accounts: [...d.accounts, { id: newId(), name: "", category: "savings", amount: "", currency: "USD", source: "manual" }],
            }))
          }
          className={investingToolbarBtn}
        >
          {tr("Add account")}
        </button>
      ) : null
    }
  >
    <div className={`${investingTableScrollWrap} mt-3`}>
      <table className={`stack-table w-full ${mode === "edit" ? "min-w-[720px]" : "min-w-[520px]"} border-collapse text-left text-sm`}>
        <thead className="bg-sunken text-xs text-subtle">
          <tr>
            <th className="px-3 py-2 font-medium">{tr("Account")}</th>
            <th className="px-3 py-2 font-medium">{tr("Group")}</th>
            <th className="px-3 py-2 text-right font-medium">{tr("Amount")}</th>
            <th className="px-3 py-2 text-right font-medium">USD</th>
            {mode === "view" ? <th className="px-3 py-2 text-right font-medium">{tr("Share")}</th> : <th className="px-3 py-2" />}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ a, usd, live, missingRate }) => {
            const isDebt = a.category === "owed_to_me" || a.category === "i_owe";
            if (mode === "edit") {
              return (
                <tr key={a.id} className="border-t border-black/5 align-top">
                  <td className="px-2 py-2">
                    <input
                      value={a.name}
                      onChange={(e) => edit((d) => ({ ...d, accounts: d.accounts.map((x) => (x.id === a.id ? { ...x, name: e.target.value } : x)) }))}
                      className={input}
                      placeholder={tr("ING, Cash…")}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <select
                      value={a.category}
                      onChange={(e) =>
                        edit((d) => ({ ...d, accounts: d.accounts.map((x) => (x.id === a.id ? { ...x, category: e.target.value as Category } : x)) }))
                      }
                      className={input}
                    >
                      {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
                        <option key={c} value={c}>
                          {tr(CATEGORY_LABEL[c])}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-2">
                    <div className="flex gap-1.5">
                      <select
                        value={a.source}
                        onChange={(e) =>
                          edit((d) => ({ ...d, accounts: d.accounts.map((x) => (x.id === a.id ? { ...x, source: e.target.value as Source } : x)) }))
                        }
                        className={`${input} w-[118px]`}
                        aria-label={tr("Source")}
                      >
                        <option value="manual">{tr("Typed")}</option>
                        <option value="stocks">{tr("Live: Stocks")}</option>
                        <option value="crypto">{tr("Live: Crypto")}</option>
                      </select>
                      {a.source === "manual" ? (
                        <>
                          <input
                            value={a.amount}
                            onChange={(e) => edit((d) => ({ ...d, accounts: d.accounts.map((x) => (x.id === a.id ? { ...x, amount: e.target.value } : x)) }))}
                            className={`${input} w-[110px] text-right tabular-nums`}
                            inputMode="decimal"
                            placeholder="0"
                          />
                          <select
                            value={a.currency}
                            onChange={(e) => edit((d) => ({ ...d, accounts: d.accounts.map((x) => (x.id === a.id ? { ...x, currency: e.target.value } : x)) }))}
                            className={`${input} w-[78px]`}
                            aria-label={tr("Currency")}
                          >
                            {[...new Set([...CURRENCIES, a.currency])].map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted">{formatUsd(usd)}</td>
                  <td className="px-2 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => edit((d) => ({ ...d, accounts: d.accounts.filter((x) => x.id !== a.id) }))}
                      className={investingToolbarBtn}
                    >
                      {tr("Delete")}
                    </button>
                  </td>
                </tr>
              );
            }
            return (
              <tr key={a.id} className="border-t border-black/5 hover:bg-surface">
                <td className="px-3 py-2.5 font-medium text-ink">
                  {a.name || "—"}
                  {live ? <span className="ml-1.5 rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">{tr("LIVE")}</span> : null}
                </td>
                <td className="px-3 py-2.5 text-xs text-muted">{tr(CATEGORY_LABEL[a.category])}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-ink-2">
                  {live ? (
                    <Link href={a.source === "stocks" ? "/investing/holdings" : "/investing/crypto"} className="text-xs underline decoration-black/15 underline-offset-2">
                      {tr("from {where}", { where: tr(a.source === "stocks" ? (brokerCashUsd > 0 ? "Portfolio + cash" : "Portfolio") : "Crypto") })}
                    </Link>
                  ) : (
                    `${parseCryptoAmount(a.amount).toLocaleString(locale, { maximumFractionDigits: 2 })} ${CURRENCY_SIGN[a.currency] ?? a.currency}`
                  )}
                </td>
                <td className={`whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums ${a.category === "i_owe" && usd > 0 ? "text-rose-700" : "text-ink"}`}>
                  {missingRate ? <span title={tr("No rate for this currency — add an override")}><AlertIcon className={`${inlineIcon} mr-1`} />{tr("no rate")}</span> : `${a.category === "i_owe" && usd > 0 ? "−" : ""}${formatUsd(usd)}`}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-muted">
                  {isDebt || sums.assets <= 0 ? "—" : `${((usd / sums.assets) * 100).toFixed(1)}%`}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-black/15 bg-background font-semibold text-ink">
            <td className="px-3 py-2" colSpan={3}>
              {tr("Net worth")}
            </td>
            <td className="px-3 py-2 text-right tabular-nums">{formatUsd(sums.net)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
    <p className="mt-2 text-[11px] text-subtle">
      {tr("Net worth = stocks + savings + crypto + owed to me − I owe. Shares are of assets (debts excluded).")}
    </p>
  </CollapsibleCard>
  );
}
