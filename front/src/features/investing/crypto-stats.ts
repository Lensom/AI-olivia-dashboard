import { parseCryptoAmount, yahooCryptoPair } from "@/features/investing/crypto-format";
import { COIN_NAMES, coinsHeld, type CryptoRefillRow, type CryptoRules, type CryptoTrade } from "@/state/crypto-store";

export type CoinPosition = {
  coin: string;
  name: string;
  amount: number;
  spent: number;
  buys: number;
  avgPrice: number | null;
  price: number | null;
  dayPct: number | null;
  value: number | null;
  dayUsd: number | null;
  pnl: number | null;
  pnlPct: number | null;
  weight: number;
};

export function buildCoinPositions(
  trades: CryptoTrade[],
  prices: Record<string, number>,
  dayPct: Record<string, number>,
): CoinPosition[] {
  const base = coinsHeld(trades).map((c) => {
    const pair = yahooCryptoPair(c.coin);
    const px = prices[pair];
    const price = typeof px === "number" && Number.isFinite(px) && px > 0 ? px : null;
    const d = dayPct[pair];
    const day = typeof d === "number" && Number.isFinite(d) ? d : null;
    const value = price != null ? price * c.amount : null;
    const pnl = value != null ? value - c.spent : null;
    return {
      coin: c.coin,
      name: COIN_NAMES[c.coin] ?? c.coin,
      amount: c.amount,
      spent: c.spent,
      buys: c.buys,
      avgPrice: c.amount > 0 ? c.spent / c.amount : null,
      price,
      dayPct: day,
      value,
      dayUsd: value != null && day != null ? value - value / (1 + day / 100) : null,
      pnl,
      pnlPct: pnl != null && c.spent > 0 ? (pnl / c.spent) * 100 : null,
      weight: 0,
    };
  });
  const total = base.reduce((a, p) => a + (p.value ?? 0), 0);
  return base.map((p) => ({ ...p, weight: total > 0 && p.value != null ? (p.value / total) * 100 : 0 }));
}

export type CryptoTotals = {
  value: number;
  dayUsd: number;
  dayPct: number | null;
  spent: number;
  /** Value − spent, over coins that have a price. */
  pnl: number | null;
  pnlPct: number | null;
  /** USD that arrived from UAH funding, the UAH paid for it and the average rate. */
  funded: number;
  fundedUah: number;
  rate: number | null;
  /** Value − funded: the return counting exchange spread and fees against you. */
  fundedReturn: number | null;
};

export function buildCryptoTotals(positions: CoinPosition[], refills: CryptoRefillRow[]): CryptoTotals {
  const priced = positions.filter((p) => p.value != null);
  const value = priced.reduce((a, p) => a + p.value!, 0);
  const dayUsd = priced.reduce((a, p) => a + (p.dayUsd ?? 0), 0);
  const spent = positions.reduce((a, p) => a + p.spent, 0);
  const pricedSpent = priced.reduce((a, p) => a + p.spent, 0);
  const funded = refills.reduce((a, r) => a + parseCryptoAmount(r.usd), 0);
  const fundedUah = refills.reduce((a, r) => a + parseCryptoAmount(r.uah), 0);
  const hasPrices = priced.length > 0;
  return {
    value,
    dayUsd,
    dayPct: hasPrices && value - dayUsd > 0 ? (dayUsd / (value - dayUsd)) * 100 : null,
    spent,
    pnl: hasPrices ? value - pricedSpent : null,
    pnlPct: hasPrices && pricedSpent > 0 ? ((value - pricedSpent) / pricedSpent) * 100 : null,
    funded,
    fundedUah,
    rate: funded > 0 && fundedUah > 0 ? fundedUah / funded : null,
    fundedReturn: hasPrices && funded > 0 && priced.length === positions.length ? value - funded : null,
  };
}

/** BTC share of the rule, normalized so BTC + ETH = 100 (the rule fields needn't add up). */
export function ruleBtcShare(rules: CryptoRules): number {
  const b = parseCryptoAmount(rules.btc_percent);
  const e = parseCryptoAmount(rules.eth_percent);
  return b + e > 0 ? b / (b + e) : 0.7;
}

/**
 * Split of a new deposit that moves the BTC/ETH mix toward the rule. All of it goes to the under-weight
 * coin until the target is reached; whatever is left follows the rule ratio.
 */
export function rebalancingSplit(deposit: number, btcValue: number, ethValue: number, btcShare: number) {
  const total = btcValue + ethValue + deposit;
  const btc = Math.min(deposit, Math.max(0, btcShare * total - btcValue));
  return { btc, eth: deposit - btc };
}
