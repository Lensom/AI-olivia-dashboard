"use client";

import { apiFetch } from "@/lib/api";
import { formatCryptoUsd, yahooCryptoPair } from "@/features/investing/crypto-format";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "./auth-store";

/** One buy: `usd` paid for `amount` coins at `price`. `ref` is the exchange order number of an imported buy. */
export type CryptoTrade = {
  id: string;
  date: string;
  coin: string;
  amount: number;
  price: number;
  usd: number;
  ref: string;
};

export type CryptoRefillRow = {
  id: string;
  date: string;
  uah: string;
  usd: string;
};

export type CryptoRules = {
  btc_percent: string;
  eth_percent: string;
  btc_note: string;
  eth_note: string;
};

/** Coins held with live quote fields, in the shape Total reads. */
export type CryptoHoldingRow = {
  id: string;
  symbol: string;
  name: string;
  quantity: string;
  quoteUsd?: string;
  dayChangePct?: string;
  valueUsd?: string;
};

export type CryptoDoc = { trades: CryptoTrade[]; refill_rows: CryptoRefillRow[]; rules: CryptoRules };
type CryptoApi = CryptoDoc & { updated_at: string | null };
export type ImportCounts = { added: number; updated: number; already: number; skipped: number };

export const COIN_NAMES: Record<string, string> = {
  BTC: "Bitcoin",
  ETH: "Ethereum",
  SOL: "Solana",
  BNB: "BNB",
  XRP: "XRP",
  ADA: "Cardano",
  DOGE: "Dogecoin",
  DOT: "Polkadot",
  AVAX: "Avalanche",
  LINK: "Chainlink",
  TON: "Toncoin",
};

const EMPTY: CryptoDoc = {
  trades: [],
  refill_rows: [],
  rules: { btc_percent: "70", eth_percent: "30", btc_note: "", eth_note: "" },
};

/** Coins held = everything bought (the same sum the server makes), biggest spend first. */
export function coinsHeld(trades: CryptoTrade[]): { coin: string; amount: number; spent: number; buys: number }[] {
  const m = new Map<string, { coin: string; amount: number; spent: number; buys: number }>();
  for (const t of trades) {
    if (!t.coin || t.amount <= 0) continue;
    const c = m.get(t.coin) ?? { coin: t.coin, amount: 0, spent: 0, buys: 0 };
    c.amount += t.amount;
    c.spent += t.usd;
    c.buys += 1;
    m.set(t.coin, c);
  }
  return [...m.values()].sort((a, b) => b.spent - a.spent);
}

type Quotes = { prices: Record<string, number>; dayPct: Record<string, number> };

type CryptoStore = {
  doc: CryptoDoc;
  holdings: CryptoHoldingRow[];
  quotes: Quotes;
  updatedAt: string | null;
  isCryptoLoading: boolean;
  error: string | null;
  /** Applies a change right away and saves it; puts the document back if saving fails. */
  edit: (change: (d: CryptoDoc) => CryptoDoc) => void;
  importBinance: (csv: string) => Promise<ImportCounts>;
  refreshCrypto: () => Promise<void>;
};

const CryptoContext = createContext<CryptoStore | null>(null);

function toDoc(res: CryptoApi): CryptoDoc {
  return { trades: res.trades, refill_rows: res.refill_rows, rules: res.rules };
}

export function CryptoProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [doc, setDoc] = useState<CryptoDoc>(EMPTY);
  const latest = useRef<CryptoDoc>(EMPTY);
  const [quotes, setQuotes] = useState<Quotes>({ prices: {}, dayPct: {} });
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [isCryptoLoading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((res: CryptoApi) => {
    const next = toDoc(res);
    latest.current = next;
    setDoc(next);
    setUpdatedAt(res.updated_at ?? null);
  }, []);

  const pairs = useMemo(
    () => [...new Set(doc.trades.map((t) => yahooCryptoPair(t.coin)).filter(Boolean))].sort().join(","),
    [doc.trades],
  );

  const loadQuotes = useCallback(async () => {
    if (!token || !pairs) return;
    try {
      const q = await apiFetch<{ prices: Record<string, number>; day_change_percent?: Record<string, number> }>(
        `/investing/quotes?tickers=${encodeURIComponent(pairs)}`,
        { token },
      );
      setQuotes({ prices: q.prices ?? {}, dayPct: q.day_change_percent ?? {} });
    } catch {
      /* prices stay "—"; the buys are still shown */
    }
  }, [token, pairs]);

  useEffect(() => {
    const tid = window.setTimeout(() => void loadQuotes(), 200);
    return () => window.clearTimeout(tid);
  }, [loadQuotes]);

  const refreshCrypto = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      apply(await apiFetch<CryptoApi>("/investing/crypto", { token }));
      setError(null);
    } catch {
      setError("Could not load crypto.");
    } finally {
      setLoading(false);
    }
  }, [token, apply]);

  useEffect(() => {
    void refreshCrypto();
  }, [refreshCrypto]);

  const edit = useCallback(
    (change: (d: CryptoDoc) => CryptoDoc) => {
      const prev = latest.current;
      const next = change(prev);
      latest.current = next;
      setDoc(next);
      apiFetch<CryptoApi>("/investing/crypto", { token: token ?? undefined, method: "PUT", body: JSON.stringify(next) })
        .then((res) => {
          setUpdatedAt(res.updated_at ?? null);
          setError(null);
        })
        .catch(() => {
          if (latest.current === next) {
            latest.current = prev;
            setDoc(prev);
          }
          setError("Could not save — the change was undone.");
        });
    },
    [token],
  );

  const importBinance = useCallback(
    async (csv: string) => {
      const res = await apiFetch<CryptoApi & ImportCounts>("/investing/crypto/import", {
        token: token ?? undefined,
        method: "POST",
        body: JSON.stringify({ csv }),
      });
      // The import saved on the server; reading the document again also picks up its new version for later saves.
      await refreshCrypto();
      return { added: res.added, updated: res.updated, already: res.already, skipped: res.skipped };
    },
    [token, refreshCrypto],
  );

  const holdings = useMemo<CryptoHoldingRow[]>(
    () =>
      coinsHeld(doc.trades).map((c) => {
        const pair = yahooCryptoPair(c.coin);
        const px = quotes.prices[pair];
        const d = quotes.dayPct[pair];
        const priced = typeof px === "number" && Number.isFinite(px);
        return {
          id: c.coin,
          symbol: c.coin,
          name: COIN_NAMES[c.coin] ?? c.coin,
          quantity: String(c.amount),
          quoteUsd: priced ? formatCryptoUsd(px) : undefined,
          dayChangePct: typeof d === "number" && Number.isFinite(d) ? `${d > 0 ? "+" : ""}${d.toFixed(2)}%` : undefined,
          valueUsd: priced ? formatCryptoUsd(px * c.amount) : undefined,
        };
      }),
    [doc.trades, quotes],
  );

  const store = useMemo<CryptoStore>(
    () => ({ doc, holdings, quotes, updatedAt, isCryptoLoading, error, edit, importBinance, refreshCrypto }),
    [doc, holdings, quotes, updatedAt, isCryptoLoading, error, edit, importBinance, refreshCrypto],
  );

  return <CryptoContext.Provider value={store}>{children}</CryptoContext.Provider>;
}

export function useCrypto() {
  const ctx = useContext(CryptoContext);
  if (!ctx) throw new Error("useCrypto must be used within CryptoProvider");
  return ctx;
}
