/** Net worth (Investing → Total): the document's types, the groups and currencies, and how its numbers are written. */

import { useCallback } from "react";
import { formatUsd } from "@/features/investing/format";
import type { TotalAccount, TotalCategory, TotalSource } from "@/features/investing/total-stats";
import { useLocale } from "@/lib/i18n";

// Mirror back/app/investing/schemas.py.
export type Category = TotalCategory;
export type Source = TotalSource;
export type Account = TotalAccount;
export type Month = { id: string; month: string; total_usd: number; breakdown: Record<string, number> };
/** Spent by year: a figure you type in, in hryvnias. */
export type ExpenseYear = { id: string; year: number; amount_uah: number };
export type TotalData = {
  accounts: Account[];
  expenses: ExpenseYear[];
  goals: Record<string, number>;
  months: Month[];
  rate_overrides: Record<string, number>;
};

export const GROUPS = [
  { key: "stocks", label: "Stocks", color: "#2a78d6" },
  { key: "savings", label: "Savings", color: "#1baf7a" },
  { key: "crypto", label: "Crypto", color: "#eda100" },
] as const;

export const CATEGORY_LABEL: Record<Category, string> = {
  stocks: "Stocks",
  savings: "Savings",
  crypto: "Crypto",
  owed_to_me: "Owed to me",
  i_owe: "I owe",
};
export const CURRENCIES = ["USD", "EUR", "RON", "UAH", "GBP", "PLN"];
export const CURRENCY_SIGN: Record<string, string> = { USD: "$", EUR: "€", UAH: "₴", GBP: "£", RON: "RON", PLN: "zł" };

export const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`);

/**
 * What a new account starts with, until its first Save: Stocks and Crypto live from the app, and an empty
 * savings row to type a bank balance into.
 */
export function freshStart(): TotalData {
  const acc = (name: string, category: Category, currency: string, source: Source = "manual"): Account => ({
    id: newId(),
    name,
    category,
    amount: "",
    currency,
    source,
  });
  return {
    accounts: [acc("Stocks", "stocks", "USD", "stocks"), acc("Crypto", "crypto", "USD", "crypto"), acc("Savings", "savings", "USD")],
    goals: { stocks: 70, savings: 20, crypto: 10 },
    expenses: [],
    months: [],
    rate_overrides: {},
  };
}

export const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";
export const input =
  "w-full rounded-lg border border-black/10 bg-white/90 px-2 py-1 text-sm text-ink-soft outline-none placeholder:text-faint focus:border-black/20 focus:bg-white";

export function formatMonth(ym: string, short: boolean, locale: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(locale, {
    month: short ? "short" : "long",
    year: short ? "2-digit" : "numeric",
    timeZone: "UTC",
  });
}

export function tone(n: number | null | undefined): string {
  if (n == null || n === 0) return "text-ink";
  return n > 0 ? "text-emerald-700" : "text-rose-700";
}
/** "₴1,051,133" / "1 051 133 ₴": whole hryvnias unless there are kopecks. */
export const uahFormat = (locale: string) => (n: number) =>
  new Intl.NumberFormat(locale, { style: "currency", currency: "UAH", currencyDisplay: "narrowSymbol", maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
export const signedUsd = (n: number) => `${n > 0 ? "+" : ""}${formatUsd(n)}`;
export const signedPct = (n: number | null, d = 1) => (n == null || !Number.isFinite(n) ? "—" : `${n > 0 ? "+" : ""}${n.toFixed(d)}%`);

/** A month as "March 2027", or "Mar 27" when short, in the page's language. */
export function useMonthLabel() {
  const locale = useLocale();
  return useCallback((ym: string, short = false) => formatMonth(ym, short, locale), [locale]);
}

/** A change to the document, applied on screen and saved with Save. */
export type Edit = (fn: (d: TotalData) => TotalData) => void;
