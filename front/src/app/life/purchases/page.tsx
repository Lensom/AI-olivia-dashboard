"use client";

import Link from "next/link";
import { ChevronIcon, inlineIcon, LinkIcon } from "@/components/layout/icons";
import type { Collection } from "@/features/life/collection/types";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import {
  CURRENCIES,
  convertTotal,
  formatMoney,
  guessCurrency,
  importLists,
  isWebLink,
  newId,
  newPurchase,
  readLists,
  savedByCurrency,
  sumByCurrency,
  type Currency,
  type Purchase,
  type PurchaseList,
  type Purchases,
  type Rates,
} from "@/features/life/purchases/types";
import { InlineEdit, Menu } from "@/features/shared/inline-edit";
import { apiFetch } from "@/lib/api";
import { ActiveFilters, FiltersPanel, FiltersToggle, listPick, listSearch } from "@/features/shared/list-page";
import { useUrlFilters } from "@/features/shared/url-filters";
import { useLocale, useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";

const card = "rounded-2xl border border-black/5 bg-white/90 shadow-card";
// 16px on phones: iOS zooms into a smaller field.
const field = "min-w-0 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-base outline-none focus:border-black/25 sm:text-sm";
const btn = "rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-sm font-medium text-ink-2 hover:bg-surface";
const chip = (on: boolean) =>
  `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${on ? "border-ink bg-ink text-paper" : "border-black/10 bg-white text-ink-2 hover:bg-surface"}`;

type Show = "all" | "to_buy" | "bought";

/** Something to buy from a line on Collecting: shown here read-only, edited there. */
type CollectionWish = { id: string; title: string; line: string; category: string; price: number | null; currency: Currency; url: string };

/** Collecting's open wishes, the edition or volume first, with the line and category they belong to. */
function openWishes(col: Collection): CollectionWish[] {
  return col.categories.flatMap((c) =>
    c.items
      .flatMap((i) => [i, ...i.children])
      .flatMap((p) =>
        p.wishes
          .filter((w) => !w.bought)
          .map((w) => ({ id: w.id, title: w.title || p.title, line: w.title ? p.title : "", category: c.name, price: w.price, currency: w.currency, url: w.url })),
      ),
  );
}

/** Remembered between visits and kept in the address; global search opens the page with `?q=`. */
type PurchaseFilters = { q: string; show: Show; category: string };
const NO_PURCHASE_FILTERS: PurchaseFilters = { q: "", show: "all", category: "" };
const PURCHASE_URL_KEYS = { q: "q", show: "show", category: "category" };
type Edit = (change: (d: Purchases) => Purchases) => void;
const SHOW_KEY = "olivia.purchases.currency";

/** "20 300 ₴ · 459 €": one sum per currency, in the order of CURRENCIES. */
function useSums() {
  const locale = useLocale();
  return (sums: Map<Currency, number>) =>
    CURRENCIES.filter((c) => sums.has(c))
      .map((c) => formatMoney(sums.get(c)!, c, locale))
      .join(" · ");
}

const parseMoney = (v: string): number | null | "bad" => {
  const s = v.trim().replace(/\s/g, "").replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000_000 ? n : "bad";
};

function PurchasesPage() {
  const t = useT();
  const locale = useLocale();
  const { token } = useAuth();
  const sums = useSums();
  const [data, setData] = useState<Purchases>({ lists: [] });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rates, setRates] = useState<Rates | null>(null);
  const [ratesDate, setRatesDate] = useState<string | null>(null);
  const [showIn, setShowIn] = useState<Currency>(() => {
    if (typeof window === "undefined") return "UAH";
    const saved = window.localStorage.getItem(SHOW_KEY);
    return CURRENCIES.includes(saved as Currency) ? (saved as Currency) : "UAH";
  });
  const [filters, setFilters] = useUrlFilters("olivia.purchases.filters", NO_PURCHASE_FILTERS, PURCHASE_URL_KEYS);
  const { q: query, show, category } = filters;
  const [filtersOpen, setFiltersOpen] = useState(false);
  // What Collecting still has to buy; null until it loads (or if it can't: your purchases show either way).
  const [wishes, setWishes] = useState<CollectionWish[] | null>(null);
  const [editing, setEditing] = useState<{ item: Purchase; listId: string; isNew: boolean } | null>(null);
  const [importing, setImporting] = useState(false);
  const [addingList, setAddingList] = useState(false);
  const latest = useRef<Purchases>({ lists: [] });

  useEffect(() => {
    if (!token) return;
    apiFetch<Purchases>("/life/purchases", { token })
      .then((d) => {
        latest.current = { lists: d.lists };
        setData(latest.current);
      })
      .catch(() => setError("Could not load your purchases. Is the backend running?"))
      .finally(() => setLoaded(true));
    apiFetch<Collection>("/life/collection", { token })
      .then((c) => setWishes(openWishes(c)))
      .catch(() => setWishes(null));
    // Official NBU rates, for the overall figure; the per-currency sums don't need them.
    apiFetch<{ to_usd: Rates; date: string | null }>("/investing/rates", { token })
      .then((r) => {
        setRates(r.to_usd);
        setRatesDate(r.date);
      })
      .catch(() => setRates(null));
  }, [token]);

  useEffect(() => {
    window.localStorage.setItem(SHOW_KEY, showIn);
  }, [showIn]);

  /** Applies a change right away and saves it; puts the lists back if saving fails. */
  const edit: Edit = (change) => {
    const prev = latest.current;
    const next = change(prev);
    latest.current = next;
    setData(next);
    apiFetch("/life/purchases", { token: token ?? undefined, method: "PUT", body: JSON.stringify(next) })
      .then(() => setError(null))
      .catch(() => {
        if (latest.current === next) {
          latest.current = prev;
          setData(prev);
        }
        setError("Could not save — the change was undone.");
      });
  };
  const editList = (listId: string, change: (l: PurchaseList) => PurchaseList) =>
    edit((d) => ({ lists: d.lists.map((l) => (l.id === listId ? change(l) : l)) }));

  const all = useMemo(() => data.lists.flatMap((l) => l.items), [data]);
  const q = query.trim().toLowerCase();
  const matches = (p: Purchase) =>
    (show === "all" || (show === "bought") === p.bought) &&
    (!category || p.category === category) &&
    (!q || [p.title, p.category, p.store, p.note].some((s) => s.toLowerCase().includes(q)));
  // Categories in use, most items first, for the Filters panel.
  const categories = useMemo(() => {
    const n = new Map<string, number>();
    for (const p of all) if (p.category.trim()) n.set(p.category, (n.get(p.category) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [all]);
  const filtering = show !== "all" || !!q || !!category;
  const counts = useMemo(() => ({ all: all.length, bought: all.filter((p) => p.bought).length }), [all]);

  const spent = sumByCurrency(all.filter((p) => p.bought), (p) => p.paid);
  // Still to buy counts Collecting's open wishes too, so it's everything you mean to buy.
  const toBuy = sumByCurrency(all.filter((p) => !p.bought), (p) => p.planned);
  for (const w of wishes ?? []) if (w.price != null) toBuy.set(w.currency, (toBuy.get(w.currency) ?? 0) + w.price);
  const wishesShown = (wishes ?? []).filter(
    (w) => show !== "bought" && !category && (!q || [w.title, w.line, w.category].some((x) => x.toLowerCase().includes(q))),
  );
  const saved = savedByCurrency(all);
  const totalIn = (s: Map<Currency, number>) => {
    const v = convertTotal(s, showIn, rates);
    return v == null ? (s.size ? null : formatMoney(0, showIn, locale)) : formatMoney(Math.round(v), showIn, locale);
  };

  const save = (item: Purchase, listId: string) => {
    edit((d) => {
      const without = d.lists.map((l) => ({ ...l, items: l.items.filter((i) => i.id !== item.id) }));
      return {
        lists: without.map((l) => {
          if (l.id !== listId) return l;
          const at = d.lists.find((x) => x.id === listId)?.items.findIndex((i) => i.id === item.id) ?? -1;
          const items = [...l.items];
          items.splice(at >= 0 ? at : items.length, 0, item);
          return { ...l, items };
        }),
      };
    });
    setEditing(null);
  };

  const addList = (title: string) => edit((d) => ({ lists: [...d.lists, { id: newId(), title: title.slice(0, 100), currency: showIn, items: [] }] }));
  const newList = addingList ? (
    <div className="w-64 max-w-full">
      <InlineEdit value="" label={t("Name of the new list")} placeholder={t("Name of the new list")} max={100} onSave={addList} onClose={() => setAddingList(false)} />
    </div>
  ) : null;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="text-3xl font-semibold text-ink">{t("Purchases")}</h1>
          <p className="mt-1 text-sm text-muted">
            {loaded && all.length
              ? [
                  counts.all - counts.bought
                    ? `${t("{n} to buy", { n: counts.all - counts.bought })}${totalIn(toBuy) ? `, ${totalIn(toBuy)}` : ""}`
                    : null,
                  counts.bought ? t("{n} bought", { n: counts.bought }) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : t("What you plan to buy and what you bought, each price in its own currency.")}
          </p>
        </div>
        {loaded ? (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setImporting(true)} className={btn}>
              {t("Import JSON")}
            </button>
            {newList ?? (
              <button type="button" onClick={() => setAddingList(true)} className="rounded-full bg-ink px-3.5 py-1.5 text-sm font-medium text-paper hover:bg-black">
                + {t("New list")}
              </button>
            )}
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800" role="alert">
          {t(error)}
        </p>
      ) : null}

      {!loaded ? (
        <p className="text-sm text-subtle">{t("Loading…")}</p>
      ) : data.lists.length === 0 ? (
        <div className={`${card} space-y-3 p-6 text-sm text-muted`}>
          <p>{t("No lists yet. Import your Notion export, or start a list of your own.")}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setImporting(true)} className={btn}>
              {t("Import JSON")}
            </button>
            {newList ?? (
              <button type="button" onClick={() => setAddingList(true)} className={btn}>
                + {t("New list")}
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* One strip, each column alike (label, value, detail): spent, still to buy, saved against the plan. */}
          <section className={`${card} grid gap-4 p-4 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-black/5`} aria-label={t("Totals")}>
            {[
              { label: t("Spent"), sums: spent, sub: t("{n} bought", { n: counts.bought }) },
              { label: t("Still to buy"), sums: toBuy, sub: wishes?.length
                  ? t("planned prices of {n} items, {m} of them from Collecting", { n: counts.all - counts.bought + wishes.length, m: wishes.length })
                  : t("planned prices of {n} items", { n: counts.all - counts.bought }),
              },
              { label: t("Saved against plan"), sums: saved, sub: t("planned minus paid, for what you bought") },
            ].map((c, i) => (
              <div key={c.label} className={`min-w-0 ${i === 0 ? "sm:pr-5" : i === 1 ? "max-sm:border-t max-sm:border-black/5 max-sm:pt-4 sm:px-5" : "max-sm:border-t max-sm:border-black/5 max-sm:pt-4 sm:pl-5"}`}>
                <p className="text-xs font-medium text-subtle">{c.label}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{totalIn(c.sums) ?? "—"}</p>
                <p className="mt-1 truncate text-xs tabular-nums text-muted">{c.sums.size > 1 || (c.sums.size === 1 && !c.sums.has(showIn)) ? sums(c.sums) : c.sub}</p>
              </div>
            ))}
          </section>
          <p className="-mt-2 flex flex-wrap items-center gap-2 text-xs text-subtle">
            <label className="inline-flex items-center gap-1.5">
              {t("Totals in")}
              <select value={showIn} onChange={(e) => setShowIn(e.target.value as Currency)} className="h-7 rounded-full border border-black/10 bg-white px-2 text-xs text-ink-2" aria-label={t("Totals in")}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <span>{rates ? t("at NBU rates of {date}", { date: ratesDate ?? "" }) : t("Exchange rates are unavailable: totals are shown per currency.")}</span>
          </p>

          <section className="space-y-2.5" aria-label={t("Filters")}>
            <div className="flex flex-wrap items-center gap-2">
              <input value={query} onChange={(e) => setFilters({ q: e.target.value })} placeholder={t("Search purchases…")} aria-label={t("Search purchases…")} className={listSearch} />
              <div className="scroll-row flex grow basis-full gap-1.5 sm:contents" role="group" aria-label={t("Show")}>
                {(
                  [
                    ["all", t("All"), counts.all],
                    ["to_buy", t("To buy"), counts.all - counts.bought],
                    ["bought", t("Bought"), counts.bought],
                  ] as const
                ).map(([value, label, n]) => (
                  <button key={value} type="button" onClick={() => setFilters({ show: value })} aria-pressed={show === value} className={chip(show === value)}>
                    {label} <span className="tabular-nums opacity-70">{n}</span>
                  </button>
                ))}
                {categories.length ? (
                  <FiltersToggle open={filtersOpen} onToggle={() => setFiltersOpen((o) => !o)} active={category ? 1 : 0} controls="purchase-filters" />
                ) : null}
              </div>
            </div>
            {filtersOpen && categories.length ? (
              <FiltersPanel id="purchase-filters">
                <select value={category} onChange={(e) => setFilters({ category: e.target.value })} aria-label={t("Category")} className={listPick(!!category)}>
                  <option value="">{t("All categories")}</option>
                  {categories.map(([c, n]) => (
                    <option key={c} value={c}>
                      {c} ({n})
                    </option>
                  ))}
                </select>
              </FiltersPanel>
            ) : null}
            {filtering ? (
              <ActiveFilters
                filters={category ? [{ label: t("Category: {v}", { v: category }), clear: () => setFilters({ category: "" }) }] : []}
                shown={all.filter(matches).length}
                onClearAll={() => setFilters(NO_PURCHASE_FILTERS)}
              />
            ) : null}
          </section>

          <div className="space-y-4">
            {data.lists.map((list, index) => (
              <ListCard
                key={list.id}
                list={list}
                index={index}
                total={data.lists.length}
                items={list.items.filter(matches)}
                show={show}
                filtering={filtering}
                onEditList={(change) => editList(list.id, change)}
                onMove={(dir) =>
                  edit((d) => {
                    const lists = [...d.lists];
                    const [moved] = lists.splice(index, 1);
                    lists.splice(index + dir, 0, moved);
                    return { lists };
                  })
                }
                onDelete={() => {
                  if (list.items.length && !window.confirm(t("Delete the list \"{title}\" with its {n} items?", { title: list.title, n: list.items.length }))) return;
                  edit((d) => ({ lists: d.lists.filter((l) => l.id !== list.id) }));
                }}
                onOpen={(item) => setEditing({ item, listId: list.id, isNew: false })}
              />
            ))}
            {wishesShown.length ? (
              <section className={`${card} p-4 sm:p-5`} aria-label={t("From Collecting")}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-base font-semibold text-ink">
                    {t("From Collecting")} <span className="text-sm font-normal tabular-nums text-subtle">{wishesShown.length}</span>
                  </h2>
                  <Link href="/life/collection" className="text-xs font-medium text-accent hover:underline">
                    {t("Edit on Collecting")}
                  </Link>
                </div>
                <ul className="mt-2 divide-y divide-black/5">
                  {wishesShown.map((w) => (
                    <li key={w.id} className="flex items-baseline gap-3 py-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-ink">{w.title}</span>
                        <span className="block truncate text-xs text-subtle">{[w.line, w.category].filter(Boolean).join(" · ")}</span>
                      </span>
                      {isWebLink(w.url) ? (
                        <a href={w.url} target="_blank" rel="noreferrer" className="shrink-0 text-muted hover:text-ink" aria-label={t("Open link for {title}", { title: w.title })}>
                          <LinkIcon className={inlineIcon} />
                        </a>
                      ) : null}
                      <span className="w-24 shrink-0 text-right text-sm tabular-nums text-ink-2">{w.price != null ? formatMoney(w.price, w.currency, locale) : "—"}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </>
      )}

      {editing ? (
        <ItemDialog
          editing={editing}
          lists={data.lists}
          onClose={() => setEditing(null)}
          onSave={save}
          onDelete={() => {
            edit((d) => ({ lists: d.lists.map((l) => ({ ...l, items: l.items.filter((i) => i.id !== editing.item.id) })) }));
            setEditing(null);
          }}
        />
      ) : null}
      {importing ? (
        <ImportDialog
          hasData={data.lists.length > 0}
          onClose={() => setImporting(false)}
          onImport={(lists, replace) => {
            edit((d) => ({ lists: replace ? lists : [...d.lists, ...lists.map((l) => (d.lists.some((x) => x.id === l.id) ? { ...l, id: newId() } : l))] }));
            setImporting(false);
          }}
        />
      ) : null}
    </div>
  );
}

/** One purchase as a line: tick, title (tap to edit), link, and one price: the planned one while it's still to buy,
 *  what you paid once bought, with how far that was from the plan under it. */
function ItemRow({ p, onTick, onOpen }: { p: Purchase; onTick: (bought: boolean) => void; onOpen: () => void }) {
  const t = useT();
  const locale = useLocale();
  const money = (v: number) => formatMoney(v, p.currency, locale);
  const diff = p.bought && p.planned != null && p.paid != null ? p.paid - p.planned : null;
  return (
    <li className="group flex items-center gap-3 px-4 py-2 hover:bg-surface">
      <button
        type="button"
        onClick={() => onTick(!p.bought)}
        aria-pressed={p.bought}
        aria-label={t("Bought: {title}", { title: p.title })}
        className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 text-[12px] font-bold leading-none transition-colors motion-reduce:transition-none ${
          p.bought ? "border-emerald-600 bg-emerald-600 text-white" : "border-black/20 bg-white text-transparent hover:border-black/45"
        }`}
      >
        ✓
      </button>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left" title={t("Edit purchase")}>
        <span className={`block truncate text-[15px] font-medium ${p.bought ? "text-muted" : "text-ink"}`}>{p.title}</span>
        {p.category || p.store ? <span className="block truncate text-xs text-subtle">{[p.category, p.store].filter(Boolean).join(" · ")}</span> : null}
      </button>
      {p.url ? (
        <a href={p.url} target="_blank" rel="noreferrer" className="shrink-0 rounded px-1 text-xs text-subtle hover:bg-black/5 hover:text-ink" title={p.url} aria-label={t("Open the link")}>
          ↗
        </a>
      ) : null}
      <span className="w-24 shrink-0 text-right tabular-nums">
        {p.bought ? (
          <>
            <span className="block text-sm text-ink">{p.paid === 0 ? <span className="text-xs text-emerald-700">{t("gift / free")}</span> : p.paid != null ? money(p.paid) : "—"}</span>
            {diff ? <span className={`block text-[11px] ${diff < 0 ? "text-emerald-700" : "text-rose-700"}`}>{diff < 0 ? "−" : "+"}{money(Math.abs(diff))}</span> : null}
          </>
        ) : (
          <span className={`block text-sm ${p.planned != null ? "text-ink-2" : "text-subtle"}`}>{p.planned != null ? money(p.planned) : "—"}</span>
        )}
      </span>
    </li>
  );
}

/** A list: what's still to buy first, what's bought folded under it. A list with everything bought shows just that. */
function ListCard({
  list,
  index,
  total,
  items,
  show,
  filtering,
  onEditList,
  onMove,
  onDelete,
  onOpen,
}: {
  list: PurchaseList;
  index: number;
  total: number;
  items: Purchase[];
  show: Show;
  filtering: boolean;
  onEditList: (change: (l: PurchaseList) => PurchaseList) => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
  onOpen: (item: Purchase) => void;
}) {
  const t = useT();
  const sums = useSums();
  const [adding, setAdding] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [pickingCurrency, setPickingCurrency] = useState(false);
  const [boughtOpen, setBoughtOpen] = useState(false);
  if (filtering && !items.length) return null;
  const toBuy = items.filter((p) => !p.bought);
  const bought = items.filter((p) => p.bought);
  // Bought ones show when asked for (the "Bought" filter or a search); otherwise they wait behind their line.
  const showBought = show === "bought" || (filtering && show !== "to_buy") || boughtOpen;
  const allBought = list.items.length > 0 && list.items.every((p) => p.bought);
  const plannedLeft = sumByCurrency(toBuy, (p) => p.planned);
  const tick = (id: string, isBought: boolean) => onEditList((l) => ({ ...l, items: l.items.map((i) => (i.id === id ? { ...i, bought: isBought } : i)) }));
  const row = (p: Purchase) => <ItemRow key={p.id} p={p} onTick={(b) => tick(p.id, b)} onOpen={() => onOpen(p)} />;

  return (
    <section className={card} aria-label={list.title}>
      <header className="group flex items-center gap-2 border-b border-black/5 px-4 py-3">
        {renaming ? (
          <div className="min-w-0 flex-1">
            <InlineEdit value={list.title} label={t("Rename")} max={100} onSave={(v) => onEditList((l) => ({ ...l, title: v }))} onClose={() => setRenaming(false)} />
          </div>
        ) : (
          <>
            <h2 className="min-w-0 truncate text-lg font-semibold text-ink">{list.title}</h2>
            <span className={`shrink-0 text-xs tabular-nums ${allBought ? "font-medium text-emerald-700" : "text-subtle"}`}>
              {list.items.filter((i) => i.bought).length}/{list.items.length}
            </span>
            {plannedLeft.size ? <span className="ml-auto truncate text-xs tabular-nums text-muted">{sums(plannedLeft)}</span> : <span className="ml-auto" />}
          </>
        )}
        {pickingCurrency ? (
          <select
            autoFocus
            value={list.currency}
            onChange={(e) => {
              onEditList((l) => ({ ...l, currency: e.target.value as Currency }));
              setPickingCurrency(false);
            }}
            onBlur={() => setPickingCurrency(false)}
            aria-label={t("Currency for new items in this list")}
            className="h-7 rounded-full border border-black/10 bg-white px-2 text-xs text-ink-2"
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        ) : null}
        <Menu
          label={t("Actions")}
          items={[
            { label: t("Rename"), onClick: () => setRenaming(true) },
            { label: `${t("New items in")} ${list.currency}…`, onClick: () => setPickingCurrency(true) },
            { label: t("Move up"), onClick: () => onMove(-1), hidden: index === 0 },
            { label: t("Move down"), onClick: () => onMove(1), hidden: index === total - 1 },
            { label: t("Delete list"), onClick: onDelete, danger: true },
          ]}
        />
      </header>

      {show !== "bought" && toBuy.length ? <ul className="divide-y divide-black/5">{toBuy.map(row)}</ul> : null}
      {show !== "bought" && !toBuy.length && allBought && !filtering ? <p className="px-4 py-2.5 text-sm text-emerald-800">✓ {t("Everything on this list is bought.")}</p> : null}

      {bought.length && show !== "to_buy" ? (
        <div className={toBuy.length && show !== "bought" ? "border-t border-black/5" : ""}>
          {show === "all" && !filtering ? (
            <button type="button" onClick={() => setBoughtOpen((o) => !o)} aria-expanded={boughtOpen} className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs font-medium text-subtle hover:bg-surface hover:text-ink">
              <span className={`text-[9px] transition-transform motion-reduce:transition-none ${boughtOpen ? "rotate-90" : ""}`} aria-hidden>
                <ChevronIcon className="h-3 w-3" />
              </span>
              {t("Bought")} <span className="tabular-nums">{bought.length}</span>
            </button>
          ) : null}
          {showBought ? <ul className="divide-y divide-black/5 bg-surface">{bought.map(row)}</ul> : null}
        </div>
      ) : null}

      <form
        className="border-t border-black/5 px-4 py-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          const title = adding.trim();
          if (!title) return;
          onEditList((l) => ({ ...l, items: [...l.items, newPurchase(title.slice(0, 300), l.currency)] }));
          setAdding("");
        }}
      >
        <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder={t("Add to {list}…", { list: list.title })} aria-label={t("Add to {list}…", { list: list.title })} className={`${field} w-full`} />
      </form>
    </section>
  );
}

function ItemDialog({
  editing,
  lists,
  onClose,
  onSave,
  onDelete,
}: {
  editing: { item: Purchase; listId: string; isNew: boolean };
  lists: PurchaseList[];
  onClose: () => void;
  onSave: (item: Purchase, listId: string) => void;
  onDelete: () => void;
}) {
  const t = useT();
  const [item, setItem] = useState(editing.item);
  const [listId, setListId] = useState(editing.listId);
  const [planned, setPlanned] = useState(editing.item.planned == null ? "" : String(editing.item.planned));
  const [paid, setPaid] = useState(editing.item.paid == null ? "" : String(editing.item.paid));
  // The store and the note are rarely filled: they wait behind "More" unless this purchase has them.
  const [more, setMore] = useState(!!(editing.item.store || editing.item.note));
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = (patch: Partial<Purchase>) => setItem((i) => ({ ...i, ...patch }));
  const p = parseMoney(planned);
  const d = parseMoney(paid);
  const badLink = !!item.url.trim() && !isWebLink(item.url);
  const invalid = !item.title.trim() || badLink || p === "bad" || d === "bad";
  const label = (text: string, input: React.ReactNode) => (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted">{text}</span>
      {input}
    </label>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={t("Edit purchase")}
        onSubmit={(e) => {
          e.preventDefault();
          if (invalid) return;
          onSave(
            { ...item, title: item.title.trim(), category: item.category.trim(), store: item.store.trim(), url: item.url.trim(), note: item.note.trim(), planned: p as number | null, paid: d as number | null },
            listId,
          );
        }}
        className="max-h-[90vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
      >
        <h2 className="text-lg font-semibold text-ink">{t("Edit purchase")}</h2>
        {label(t("Title"), <input ref={first} required maxLength={300} value={item.title} onChange={(e) => set({ title: e.target.value })} className={`${field} w-full`} />)}
        <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
          {label(
            t("Planned price"),
            <input inputMode="decimal" value={planned} onChange={(e) => setPlanned(e.target.value)} aria-invalid={p === "bad"} className={`${field} w-full ${p === "bad" ? "border-rose-400" : ""}`} />,
          )}
          {label(
            t("Paid"),
            <input inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder={t("0 = gift")} aria-invalid={d === "bad"} className={`${field} w-full ${d === "bad" ? "border-rose-400" : ""}`} />,
          )}
          {label(
            t("Currency"),
            <select value={item.currency} onChange={(e) => set({ currency: e.target.value as Currency })} className={`${field} w-full`}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>,
          )}
        </div>
        {p === "bad" || d === "bad" ? <p className="text-xs text-rose-700">{t("A price is a number of 0 or more, like 1299 or 10.81.")}</p> : null}
        {label(t("Link"), <input value={item.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://…" aria-invalid={badLink} className={`${field} w-full ${badLink ? "border-rose-400" : ""}`} />)}
        {badLink ? <p className="text-xs text-rose-700">{t("A link must start with http:// or https://")}</p> : null}
        {label(t("Category"), <input maxLength={100} value={item.category} onChange={(e) => set({ category: e.target.value })} placeholder="Logitech" className={`${field} w-full`} />)}
        {more ? (
          <>
            {label(t("Store"), <input maxLength={100} value={item.store} onChange={(e) => set({ store: e.target.value })} placeholder="Rozetka" className={`${field} w-full`} />)}
            {label(t("Note"), <textarea maxLength={2000} rows={2} value={item.note} onChange={(e) => set({ note: e.target.value })} className={`${field} w-full`} />)}
          </>
        ) : (
          <button type="button" onClick={() => setMore(true)} className="text-xs font-medium text-subtle hover:text-ink">
            + {t("Store and note")}
          </button>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-ink-2">
            <input type="checkbox" checked={item.bought} onChange={(e) => set({ bought: e.target.checked })} className="h-4 w-4 accent-emerald-600" />
            {t("Bought")}
          </label>
          <label className="ml-auto flex items-center gap-1.5 text-xs text-muted">
            {t("List")}
            <select value={listId} onChange={(e) => setListId(e.target.value)} className={field}>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <button type="button" onClick={onDelete} className="rounded-full px-3 py-1.5 text-sm text-rose-700 hover:bg-rose-50">
            {t("Delete")}
          </button>
          <button type="button" onClick={onClose} className="ml-auto rounded-full px-3 py-1.5 text-sm text-muted hover:bg-sunken">
            {t("Cancel")}
          </button>
          <button type="submit" disabled={invalid} className="rounded-full bg-ink px-4 py-1.5 text-sm font-medium text-paper disabled:opacity-40">
            {t("Save")}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Paste or pick the Notion export (or this page's own); pick each list's currency, since Notion didn't keep it. */
function ImportDialog({ hasData, onImport, onClose }: { hasData: boolean; onImport: (lists: PurchaseList[], replace: boolean) => void; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState("");
  const [currencies, setCurrencies] = useState<Record<string, Currency>>({});
  const [replace, setReplace] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => {
    if (!text.trim()) return null;
    try {
      return readLists(JSON.parse(text)) ?? "bad";
    } catch {
      return "bad" as const;
    }
  }, [text]);
  const currencyOf = (id: string) => currencies[id] ?? guessCurrency(id);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={t("Import JSON")} className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <h2 className="text-lg font-semibold text-ink">{t("Import JSON")}</h2>
        <p className="text-sm text-muted">{t("Paste the export or pick the file. The Notion page didn't record currencies: choose one for each list, then fix single items later.")}</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => fileRef.current?.click()} className={btn}>
            {t("Choose file")}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) f.text().then(setText);
              e.target.value = "";
            }}
          />
        </div>
        <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder='{"lists": [...]}' className={`${field} w-full font-mono text-xs`} aria-label={t("JSON")} />
        {parsed === "bad" ? <p className="text-xs text-rose-700">{t("This isn't a purchases export: it needs a \"lists\" array with \"items\".")}</p> : null}
        {parsed && parsed !== "bad" ? (
          <ul className="divide-y divide-black/5 rounded-xl border border-black/5">
            {parsed.map((l) => (
              <li key={l.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium text-ink">{l.title}</span>
                <span className="text-xs tabular-nums text-subtle">{t("{n} items", { n: l.count })}</span>
                <select
                  value={currencyOf(l.id)}
                  onChange={(e) => setCurrencies((c) => ({ ...c, [l.id]: e.target.value as Currency }))}
                  aria-label={t("Currency of {list}", { list: l.title })}
                  className="h-7 rounded-full border border-black/10 bg-white px-2 text-xs text-ink-2"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        ) : null}
        {hasData ? (
          <label className="flex items-center gap-2 text-sm text-ink-2">
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            {t("Replace my lists (otherwise added after them)")}
          </label>
        ) : null}
        <div className="flex items-center gap-2 pt-1">
          <button type="button" onClick={onClose} className="ml-auto rounded-full px-3 py-1.5 text-sm text-muted hover:bg-sunken">
            {t("Cancel")}
          </button>
          <button
            type="button"
            disabled={!parsed || parsed === "bad"}
            onClick={() => parsed && parsed !== "bad" && onImport(importLists(parsed, currencyOf), replace || !hasData)}
            className="rounded-full bg-ink px-4 py-1.5 text-sm font-medium text-paper disabled:opacity-40"
          >
            {t("Import")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** `?q=` (from global search) pre-fills the search box: the filters are read from the address on arrival. */
function PurchasesRoute() {
  return (
    <RequireAuth>
      <PurchasesPage />
    </RequireAuth>
  );
}

export default function PurchasesRoutePage() {
  return (
    <Suspense>
      <PurchasesRoute />
    </Suspense>
  );
}
