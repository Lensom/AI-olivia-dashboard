"use client";

import { useMemo, useRef, useState } from "react";
import { formatCryptoUsd, parseCryptoAmount } from "@/features/investing/crypto-format";
import { buildCoinPositions, buildCryptoTotals, rebalancingSplit, ruleBtcShare } from "@/features/investing/crypto-stats";
import { investingTableScrollWrap, investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { useLocale, useT } from "@/lib/i18n";
import { offerUndo, putBack } from "@/lib/undo";
import { type CryptoDoc, type CryptoTrade, useCrypto } from "@/state/crypto-store";
import { CryptoSkeleton } from "@/components/skeletons/investing";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";
const field =
  "min-w-0 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-base outline-none focus:border-black/25 sm:text-sm";
const th = "px-3 py-2.5 text-xs font-medium text-subtle";
const td = "px-3 py-2.5 align-middle tabular-nums";
const primaryBtn =
  "rounded-full bg-ink px-3.5 py-1.5 text-xs font-medium text-paper hover:bg-ink-soft disabled:opacity-40";
const linkBtn = "text-xs text-muted underline decoration-black/15 underline-offset-2 hover:text-ink";

function tone(n: number | null | undefined): string {
  if (n == null || Math.abs(n) < 0.005) return "text-ink";
  return n > 0 ? "text-emerald-700" : "text-rose-700";
}
const signedUsd = (n: number | null) => (n == null ? "—" : `${n > 0 ? "+" : ""}${formatCryptoUsd(n)}`);
const signedPct = (n: number | null, d = 1) => (n == null ? "—" : `${n > 0 ? "+" : ""}${n.toFixed(d)}%`);
const today = () => new Date().toLocaleDateString("sv-SE");

export default function CryptoPage() {
  const { doc, quotes, isCryptoLoading, error, edit } = useCrypto();
  const t = useT();

  const positions = useMemo(() => buildCoinPositions(doc.trades, quotes.prices, quotes.dayPct), [doc.trades, quotes]);
  const totals = useMemo(() => buildCryptoTotals(positions, doc.refill_rows), [positions, doc.refill_rows]);
  const hasPrices = positions.some((p) => p.price != null);

  if (isCryptoLoading && doc.trades.length === 0) {
    return <CryptoSkeleton />;
  }

  return (
    <div className="space-y-5">
      {error ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-900">{t(error)}</p>
      ) : null}

      <section className={`${card} grid grid-cols-1 gap-4 sm:grid-cols-3`}>
        <Stat
          label="Worth now"
          value={hasPrices ? formatCryptoUsd(totals.value) : "—"}
          sub={
            hasPrices ? (
              <span className={tone(totals.dayUsd)}>
                {t("{v} today", { v: `${signedUsd(totals.dayUsd)} (${signedPct(totals.dayPct, 2)})` })}
              </span>
            ) : (
              t("Waiting for prices")
            )
          }
        />
        <Stat label="Spent on coins" value={formatCryptoUsd(totals.spent)} sub={t("{n} buys", { n: doc.trades.length })} />
        <Stat
          label="Profit / loss"
          value={signedUsd(totals.pnl)}
          valueTone={tone(totals.pnl)}
          sub={<span className={tone(totals.pnlPct)}>{signedPct(totals.pnlPct)}</span>}
        />
      </section>

      <CoinsTable positions={positions} />

      {positions.some((p) => p.coin === "BTC") && positions.some((p) => p.coin === "ETH") ? (
        <SplitCard doc={doc} edit={edit} positions={positions} />
      ) : null}

      <Buys doc={doc} edit={edit} />

      <Funding doc={doc} edit={edit} funded={totals.funded} fundedUah={totals.fundedUah} rate={totals.rate} spent={totals.spent} fundedReturn={totals.fundedReturn} />
    </div>
  );
}

function Stat({ label, value, valueTone, sub }: { label: string; value: string; valueTone?: string; sub?: React.ReactNode }) {
  const t = useT();
  return (
    <div className="min-w-0">
      <p className="text-xs text-subtle">{t(label)}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${valueTone ?? "text-ink"}`}>{value}</p>
      {sub ? <p className="mt-0.5 text-xs text-muted">{sub}</p> : null}
    </div>
  );
}

function CoinsTable({ positions }: { positions: ReturnType<typeof buildCoinPositions> }) {
  const t = useT();
  const locale = useLocale();
  if (positions.length === 0) {
    return <p className={`${card} text-sm text-muted`}>{t("No buys yet. Add one below or import your Binance order history.")}</p>;
  }
  return (
    <div className={`${investingTableScrollWrap} bg-white/90`}>
      <table className="stack-table w-full min-w-[640px] border-collapse text-sm">
        <thead className="bg-sunken">
          <tr>
            <th className={`${th} text-left`}>{t("Coin")}</th>
            <th className={`${th} text-right`}>{t("Amount")}</th>
            <th className={`${th} text-right`}>{t("Price")}</th>
            <th className={`${th} text-right`}>{t("Value")}</th>
            <th className={`${th} text-right`}>{t("Avg buy")}</th>
            <th className={`${th} text-right`}>{t("Profit / loss")}</th>
          </tr>
        </thead>
        <tbody>
          {positions.map((p) => (
            <tr key={p.coin} className="border-t border-black/5">
              <td className={`${td} text-left`}>
                <span className="font-semibold text-ink">{p.coin}</span>{" "}
                {p.name !== p.coin ? <span className="text-xs text-subtle">{p.name}</span> : null}
              </td>
              <td className={`${td} text-right text-ink-2`}>{p.amount.toLocaleString(locale, { maximumFractionDigits: 8 })}</td>
              <td className={`${td} text-right text-ink-2`}>
                {p.price != null ? formatCryptoUsd(p.price) : "—"}
                <span className={`block text-[11px] ${p.dayPct == null ? "text-subtle" : tone(p.dayPct)}`}>
                  {t("{v} today", { v: signedPct(p.dayPct, 2) })}
                </span>
              </td>
              <td className={`${td} text-right font-medium text-ink`}>
                {p.value != null ? formatCryptoUsd(p.value) : "—"}
                {p.value != null ? <span className="block text-[11px] font-normal text-subtle">{p.weight.toFixed(0)}%</span> : null}
              </td>
              <td className={`${td} text-right text-ink-2`}>
                {p.avgPrice != null ? formatCryptoUsd(p.avgPrice) : "—"}
                <span className="block text-[11px] text-subtle">{t("{n} buys", { n: p.buys })}</span>
              </td>
              <td className={`${td} text-right`}>
                <span className={`font-semibold ${tone(p.pnl)}`}>{signedUsd(p.pnl)}</span>
                <span className={`block text-[11px] ${tone(p.pnlPct)}`}>{signedPct(p.pnlPct)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Edit = (change: (d: CryptoDoc) => CryptoDoc) => void;

/** The BTC / ETH target and where a new deposit should go to get back to it. */
function SplitCard({ doc, edit, positions }: { doc: CryptoDoc; edit: Edit; positions: ReturnType<typeof buildCoinPositions> }) {
  const t = useT();
  const [deposit, setDeposit] = useState("100");
  const btcValue = positions.find((p) => p.coin === "BTC")?.value ?? 0;
  const ethValue = positions.find((p) => p.coin === "ETH")?.value ?? 0;
  const pair = btcValue + ethValue;
  const target = ruleBtcShare(doc.rules);
  const now = pair > 0 ? btcValue / pair : null;
  const split = rebalancingSplit(parseCryptoAmount(deposit), btcValue, ethValue, target);
  const setTarget = (v: string) => {
    const btc = Math.min(100, Math.max(0, Math.round(parseCryptoAmount(v))));
    if (btc === Math.round(target * 100)) return;
    edit((d) => ({ ...d, rules: { ...d.rules, btc_percent: String(btc), eth_percent: String(100 - btc) } }));
  };

  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-ink">{t("BTC / ETH split")}</h2>
      <div className="mt-3 space-y-2 text-xs text-muted">
        {[
          { label: "Now", btc: now },
          { label: "Target", btc: target },
        ].map((row) => (
          <div key={row.label} className="grid grid-cols-[52px_1fr_auto] items-center gap-3">
            <span>{t(row.label)}</span>
            <div className="flex h-2.5 overflow-hidden rounded-full bg-black/5">
              {row.btc != null ? (
                <>
                  <div className="bg-gold" style={{ width: `${row.btc * 100}%` }} />
                  <div className="bg-chart-alt" style={{ width: `${(1 - row.btc) * 100}%` }} />
                </>
              ) : null}
            </div>
            <span className="whitespace-nowrap tabular-nums">
              {row.btc != null ? `BTC ${(row.btc * 100).toFixed(0)}% · ETH ${((1 - row.btc) * 100).toFixed(0)}%` : "—"}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-2">
        <label className="flex items-center gap-2">
          {t("Target BTC, %")}
          <input
            key={doc.rules.btc_percent}
            defaultValue={Math.round(target * 100)}
            onBlur={(e) => setTarget(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className={`${field} w-20 text-center tabular-nums`}
            inputMode="numeric"
          />
        </label>
        <span className="text-subtle">·</span>
        <label className="flex items-center gap-2">
          {t("Next deposit, $")}
          <input value={deposit} onChange={(e) => setDeposit(e.target.value)} className={`${field} w-24 text-center tabular-nums`} inputMode="decimal" />
        </label>
        <span>
          →{" "}
          <span className="font-semibold tabular-nums">
            BTC {formatCryptoUsd(split.btc)} · ETH {formatCryptoUsd(split.eth)}
          </span>
        </span>
      </div>
    </section>
  );
}

type Draft = { id: string | null; date: string; coin: string; usd: string; price: string };

function Buys({ doc, edit }: { doc: CryptoDoc; edit: Edit }) {
  const t = useT();
  const locale = useLocale();
  const { importBinance } = useCrypto();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => [...doc.trades].sort((a, b) => b.date.localeCompare(a.date)), [doc.trades]);
  const coins = useMemo(() => [...new Set(doc.trades.map((x) => x.coin))], [doc.trades]);

  const usd = parseCryptoAmount(draft?.usd ?? "");
  const price = parseCryptoAmount(draft?.price ?? "");
  const canSave = draft != null && draft.date && draft.coin.trim() && usd > 0 && price > 0;

  const save = () => {
    if (!draft || !canSave) return;
    const editing = draft.id ? doc.trades.find((x) => x.id === draft.id) : undefined;
    const trade: CryptoTrade = {
      id: draft.id ?? crypto.randomUUID(),
      date: draft.date,
      coin: draft.coin.trim().toUpperCase(),
      usd,
      price,
      amount: usd / price,
      // A changed imported buy is no longer the exchange's order, so it stops being matched by number.
      ref: editing && editing.usd === usd && editing.price === price ? editing.ref : "",
    };
    edit((d) => ({ ...d, trades: draft.id ? d.trades.map((x) => (x.id === draft.id ? trade : x)) : [...d.trades, trade] }));
    setDraft(null);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    setNote(null);
    try {
      const c = await importBinance(await file.text());
      setNote(t("Imported: {added} new, {updated} updated, {already} already here, {skipped} skipped (sells, cancelled, coin-for-coin).", c));
    } catch (e) {
      setNote((e as { message?: string }).message ?? t("Could not import the file."));
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const fmtDate = (iso: string) => {
    const d = new Date(`${iso}T00:00`);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">{t("Buys")}</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={importing} className={`${investingToolbarBtn} disabled:opacity-50`}>
            {importing ? t("Importing…") : t("Import from Binance")}
          </button>
          <button
            type="button"
            onClick={() => setDraft({ id: null, date: today(), coin: coins[0] ?? "BTC", usd: "", price: "" })}
            className={primaryBtn}
          >
            {t("Add buy")}
          </button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
        </div>
      </div>
      <p className="text-xs text-subtle">
        {t("Binance: Orders → Spot Order → Order History → Export. Buys already here are matched, not added twice.")}
      </p>
      {note ? <p className="rounded-xl bg-sunken px-4 py-2.5 text-sm text-ink-2">{note}</p> : null}

      {draft ? (
        <form
          className={`${card} grid grid-cols-2 items-end gap-3 sm:grid-cols-[auto_6rem_1fr_1fr_auto]`}
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label className="grid gap-1 text-xs text-muted">
            {t("Date")}
            <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} className={field} />
          </label>
          <label className="grid gap-1 text-xs text-muted">
            {t("Coin")}
            <input
              value={draft.coin}
              onChange={(e) => setDraft({ ...draft, coin: e.target.value.toUpperCase() })}
              className={`${field} uppercase`}
              list="crypto-coins"
              placeholder="BTC"
            />
            <datalist id="crypto-coins">
              {coins.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <label className="grid gap-1 text-xs text-muted">
            {t("Paid, $")}
            <input value={draft.usd} onChange={(e) => setDraft({ ...draft, usd: e.target.value })} className={`${field} tabular-nums`} inputMode="decimal" placeholder="100" />
          </label>
          <label className="grid gap-1 text-xs text-muted">
            {t("Price, $")}
            <input value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} className={`${field} tabular-nums`} inputMode="decimal" placeholder="90000" />
          </label>
          <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
            <button type="submit" disabled={!canSave} className={primaryBtn}>
              {draft.id ? t("Save") : t("Add")}
            </button>
            <button type="button" onClick={() => setDraft(null)} className={investingToolbarBtn}>
              {t("Cancel")}
            </button>
          </div>
          <p className="col-span-full text-xs text-subtle">
            {usd > 0 && price > 0
              ? t("You get {v} {coin}", { v: (usd / price).toLocaleString(locale, { maximumFractionDigits: 8 }), coin: draft.coin || "" })
              : t("Coins are worked out from what you paid and the price.")}
          </p>
        </form>
      ) : null}

      {rows.length > 0 ? (
        <div className={`${investingTableScrollWrap} bg-white/90`}>
          <table className="stack-table w-full min-w-[620px] border-collapse text-sm">
            <thead className="bg-sunken">
              <tr>
                <th className={`${th} text-left`}>{t("Date")}</th>
                <th className={`${th} text-left`}>{t("Coin")}</th>
                <th className={`${th} text-right`}>{t("Amount")}</th>
                <th className={`${th} text-right`}>{t("Price")}</th>
                <th className={`${th} text-right`}>{t("Paid")}</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-black/5 hover:bg-surface">
                  <td className={`${td} text-left text-ink-2`}>{fmtDate(r.date)}</td>
                  <td className={`${td} text-left font-semibold text-ink`}>{r.coin}</td>
                  <td className={`${td} text-right text-ink-2`}>{r.amount.toLocaleString(locale, { maximumFractionDigits: 8 })}</td>
                  <td className={`${td} text-right text-ink-2`}>{formatCryptoUsd(r.price)}</td>
                  <td className={`${td} text-right font-medium text-ink`}>{formatCryptoUsd(r.usd)}</td>
                  <td className={`${td} whitespace-nowrap text-right`}>
                    <button
                      type="button"
                      className={linkBtn}
                      onClick={() => setDraft({ id: r.id, date: r.date, coin: r.coin, usd: String(r.usd), price: String(r.price) })}
                    >
                      {t("Edit")}
                    </button>
                    <button
                      type="button"
                      className={`${linkBtn} ml-3`}
                      onClick={() => {
                        const at = doc.trades.findIndex((x) => x.id === r.id);
                        edit((d) => ({ ...d, trades: d.trades.filter((x) => x.id !== r.id) }));
                        offerUndo("/investing/crypto", t("Buy deleted"), () => edit((d) => ({ ...d, trades: putBack(d.trades, r, at) })));
                      }}
                    >
                      {t("Delete")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

/** A text cell that saves when you leave it, so typing doesn't send a save per key. */
function CellInput({ value, onCommit, className, placeholder }: { value: string; onCommit: (v: string) => void; className: string; placeholder?: string }) {
  return (
    <input
      key={value}
      defaultValue={value}
      onBlur={(e) => e.target.value.trim() !== value && onCommit(e.target.value.trim())}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className={className}
      placeholder={placeholder}
      inputMode={placeholder === "DD.MM.YYYY" ? undefined : "decimal"}
    />
  );
}

function Funding({
  doc,
  edit,
  funded,
  fundedUah,
  rate,
  spent,
  fundedReturn,
}: {
  doc: CryptoDoc;
  edit: Edit;
  funded: number;
  fundedUah: number;
  rate: number | null;
  spent: number;
  fundedReturn: number | null;
}) {
  const t = useT();
  const locale = useLocale();
  const setRow = (id: string, patch: Partial<CryptoDoc["refill_rows"][number]>) =>
    edit((d) => ({ ...d, refill_rows: d.refill_rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));

  return (
    <details className={`${card} group`}>
      <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-ink">
          <span className="mr-1.5 inline-block text-subtle transition group-open:rotate-90">›</span>
          {t("Funding: UAH → USD")}
        </span>
        <span className="text-xs tabular-nums text-muted">
          {funded > 0
            ? t("{usd} from {uah} UAH, {rate} UAH/$", {
                usd: formatCryptoUsd(funded),
                uah: fundedUah.toLocaleString(locale, { maximumFractionDigits: 0 }),
                rate: rate ? rate.toFixed(2) : "—",
              })
            : t("Not filled in")}
        </span>
      </summary>

      {funded > 0 ? (
        <p className="mt-3 text-sm text-ink-2">
          {t("Funded − spent on coins: {v}.", { v: formatCryptoUsd(funded - spent) })}{" "}
          {fundedReturn != null ? (
            <>
              {t("Return on the dollars that arrived:")}{" "}
              <span className={`font-semibold ${tone(fundedReturn)}`}>
                {signedUsd(fundedReturn)} ({signedPct((fundedReturn / funded) * 100)})
              </span>
            </>
          ) : null}
        </p>
      ) : null}

      <div className={`${investingTableScrollWrap} mt-3`}>
        <table className="stack-table w-full min-w-[520px] border-collapse text-sm">
          <thead className="bg-sunken">
            <tr>
              <th className={`${th} text-left`}>{t("Date")}</th>
              <th className={`${th} text-left`}>UAH</th>
              <th className={`${th} text-left`}>USD</th>
              <th className={`${th} text-right`}>{t("Rate, UAH/$")}</th>
              <th className={th} />
            </tr>
          </thead>
          <tbody>
            {doc.refill_rows.map((r) => {
              const uah = parseCryptoAmount(r.uah);
              const usd = parseCryptoAmount(r.usd);
              return (
                <tr key={r.id} className="border-t border-black/5">
                  <td className="px-2 py-1.5">
                    <CellInput value={r.date} onCommit={(v) => setRow(r.id, { date: v })} className={`${field} w-32`} placeholder="DD.MM.YYYY" />
                  </td>
                  <td className="px-2 py-1.5">
                    <CellInput value={r.uah} onCommit={(v) => setRow(r.id, { uah: v })} className={`${field} w-28 tabular-nums`} placeholder="5000" />
                  </td>
                  <td className="px-2 py-1.5">
                    <CellInput value={r.usd} onCommit={(v) => setRow(r.id, { usd: v })} className={`${field} w-28 tabular-nums`} placeholder="120" />
                  </td>
                  <td className={`${td} text-right text-muted`}>{uah > 0 && usd > 0 ? (uah / usd).toFixed(2) : "—"}</td>
                  <td className={`${td} text-right`}>
                    <button
                      type="button"
                      className={linkBtn}
                      onClick={() => {
                        const at = doc.refill_rows.findIndex((x) => x.id === r.id);
                        edit((d) => ({ ...d, refill_rows: d.refill_rows.filter((x) => x.id !== r.id) }));
                        offerUndo("/investing/crypto", t("Top-up deleted"), () => edit((d) => ({ ...d, refill_rows: putBack(d.refill_rows, r, at) })));
                      }}
                    >
                      {t("Delete")}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        onClick={() =>
          edit((d) => ({
            ...d,
            refill_rows: [...d.refill_rows, { id: crypto.randomUUID(), date: new Date().toLocaleDateString("ru-RU"), uah: "", usd: "" }],
          }))
        }
        className={`${investingToolbarBtn} mt-3`}
      >
        {t("Add funding row")}
      </button>
    </details>
  );
}
