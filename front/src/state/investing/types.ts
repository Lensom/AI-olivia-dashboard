/** Types of the Investing store: the documents it loads and saves, the import summaries and the store itself. */

import type { InvestingHolding } from "@/features/investing/types";

export type InvestingCapitalEntry = {
  id: string;
  date: string;
  deposit: string;
  total_value: string;
  roi_percent: string;
  one_year_percent: string;
};

export type InvestingActivity = {
  id: string;
  type: "buy" | "sell";
  name: string;
  ticker: string;
  category: string;
  count: number;
  price: string;
  currency: string;
  amount: string;
  gains_losses: string;
  commission: string;
  date: string;
  amount_usd?: string;
  gains_losses_usd?: string;
  commission_usd?: string;
  fx_rate_to_usd?: string;
};

export type InvestingActivityYearSummary = {
  year: string;
  purchases_amount: string;
  purchases_commission: string;
  sales_amount: string;
  sales_pnl: string;
  sales_commission: string;
  net_cash_flow: string;
};

export type InvestingRefillRow = {
  id: string;
  date: string;
  amount: string;
  commission: string;
};

export type InvestingPickingRow = {
  id: string;
  /** etf_reit_fund | value_blue_chips */
  bucket: string;
  name: string;
  ticker: string;
  industry: string;
  pe: string;
  eps: string;
  beta: string;
  div_yield: string;
  /** From quote API on load (not persisted) */
  current_price: string;
  day_change_pct: string;
  strong_buy_until: string;
  may_buy_until: string;
  buy_right_now: string;
  price_goal_1y: string;
  price_goal_5y: string;
  notes: string;
};

/** A fee paid outside the broker for one deposit, in USD (mirrors ExternalFeeRow in back/app/investing/schemas.py). */
export type ExternalFeeRow = { id: string; date: string; amount: string; note: string };
/** Margin interest the broker charged on one day, in USD. */
export type BrokerInterestRow = { date: string; amount: string };

export type InvestingStore = {
  /** Loads the data on a page that isn't an investing one (search, for your tickers). Investing pages load it themselves. */
  ensureLoaded: () => void;
  holdings: InvestingHolding[];
  /** `fromBroker`: positions come from Freedom24 (shares and prices are read-only; targets etc. stay yours). */
  holdingsMeta: { source: "server" | "default"; updatedAt: string | null; fromBroker?: boolean };
  /** "freedom24" when live prices come from the broker in real time. */
  quotesSource: string;
  capitalEntries: InvestingCapitalEntry[];
  capitalEntriesMeta: { updatedAt: string | null };
  activities: InvestingActivity[];
  activitiesSummary: InvestingActivityYearSummary[];
  /** `fromBroker`: trades come from Freedom24 and can't be edited or imported. */
  activitiesMeta: { updatedAt: string | null; fromBroker?: boolean };
  pickingRows: InvestingPickingRow[];
  pickingMeta: { updatedAt: string | null };
  isPickingLoading: boolean;
  isPickingSaving: boolean;
  isPickingDirty: boolean;
  refills: InvestingRefillRow[];
  operatingExpensesUsd: string;
  /** Fees paid outside the broker, added to its fees (kept by hand: the broker never sees them). */
  externalFeesUsd: string;
  externalFees: ExternalFeeRow[];
  /** Margin interest charged by the broker (Freedom24 only; read-only). */
  brokerInterestUsd: string;
  /** The same interest by day (for the dated list of fees). */
  brokerInterest: BrokerInterestRow[];
  /** `fromBroker`: deposits come from Freedom24; only the operating-expenses override is yours. */
  refillsMeta: { updatedAt: string | null; fromBroker?: boolean };
  isRefillsLoading: boolean;
  isRefillsSaving: boolean;
  isRefillsDirty: boolean;
  isActivitiesLoading: boolean;
  isActivitiesSaving: boolean;
  isActivitiesDirty: boolean;
  isCapitalEntriesLoading: boolean;
  isCapitalEntriesDirty: boolean;
  isCapitalEntriesSaving: boolean;
  metrics: { divYieldPercent: string; beta: string; allocationPercent: Record<string, string> };
  isMetricsLoading: boolean;
  isHoldingsLoading: boolean;
  isMarketPricesLoading: boolean;
  notes: string;
  notesMeta: { updatedAt: string | null };
  isNotesLoading: boolean;
  isNotesSaving: boolean;
  isNotesDirty: boolean;
  isHoldingsDirty: boolean;
  isHoldingsSaving: boolean;
  updateHolding: (id: string, patch: Partial<InvestingHolding>) => void;
  addHolding: () => void;
  deleteHolding: (id: string) => void;
  reset: () => void;
  updateCapitalEntry: (id: string, patch: Partial<InvestingCapitalEntry>) => void;
  addCapitalEntry: () => void;
  deleteCapitalEntry: (id: string) => void;
  updateActivity: (id: string, patch: Partial<InvestingActivity>) => void;
  addActivity: (type: "buy" | "sell") => void;
  deleteActivity: (id: string) => void;
  updatePickingRow: (id: string, patch: Partial<InvestingPickingRow>) => void;
  /** Adds one empty row, or one row per `init` entry (e.g. holdings not on the watchlist yet). */
  addPickingRow: (init?: Partial<InvestingPickingRow>[]) => void;
  deletePickingRow: (id: string) => void;
  refreshPicking: () => Promise<void>;
  savePicking: () => Promise<void>;
  updateRefill: (id: string, patch: Partial<InvestingRefillRow>) => void;
  addRefill: () => void;
  deleteRefill: (id: string) => void;
  setOperatingExpensesUsd: (value: string) => void;
  setExternalFees: (fn: (rows: ExternalFeeRow[]) => ExternalFeeRow[]) => void;
  refreshRefills: () => Promise<void>;
  saveRefills: () => Promise<void>;
  refreshActivities: () => Promise<void>;
  saveActivities: () => Promise<void>;
  /** Adds one trade at the top and saves the whole log right away (with any other pending edits). */
  createActivity: (init: Omit<InvestingActivity, "id">) => Promise<void>;
  refreshCapitalEntries: () => Promise<void>;
  saveCapitalEntries: () => Promise<void>;
  refreshHoldings: () => Promise<void>;
  refreshMarketPrices: () => Promise<void>;
  saveHoldings: () => Promise<void>;
  importHoldings: (file: File) => Promise<InvestingHoldingsImportSummary>;
  syncHoldingsFromFreedom24: () => Promise<InvestingHoldingsImportSummary>;
  importActivities: (file: File) => Promise<InvestingActivitiesImportSummary>;
  autofillHoldingProfiles: () => Promise<{ filled: string[]; notFound: string[] }>;
  setNotes: (next: string) => void;
  refreshNotes: () => Promise<void>;
  saveNotes: () => Promise<void>;
  refreshMetrics: () => Promise<void>;
  updateMetrics: (
    patch: Partial<{ divYieldPercent: string; beta: string; allocationPercent: Record<string, string> }>,
  ) => Promise<void>;
};

export type InvestingActivitiesImportSummary = {
  added: number;
  addedBuys: number;
  addedSells: number;
  /** Already present: same broker Trade#, or a matching hand-entered trade. */
  duplicates: number;
  skippedFx: number;
  invalid: string[];
};

export type InvestingActivityImportRow = {
  trade_id: string;
  type: "buy" | "sell";
  ticker: string;
  name: string;
  category: string;
  count: number;
  price: number;
  currency: string;
  amount: number;
  commission: number;
  gains_losses: number;
  date: string;
};

export type InvestingHoldingsImportSummary = {
  added: string[];
  updated: string[];
  /** Holdings already in the table but absent from the file (kept as-is). */
  notInFile: string[];
  skipped: string[];
};

export type InvestingHoldingImportRow = {
  ticker: string;
  shares: number;
  avgBuyPrice: number;
  marketPrice: number;
  marketValue: number;
  /** Looked up server-side; empty when unknown. */
  name?: string;
  industry?: string;
};
