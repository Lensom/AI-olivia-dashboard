"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { FundingTab } from "@/features/investing/operations/funding";
import { TradesTab } from "@/features/investing/operations/trades";
import { useStoredState } from "@/features/shared/url-filters";
import { useT } from "@/lib/i18n";

/*
 * Operations: every movement of money on the account in one place. Trades (buys and sells) and deposits & fees
 * used to be the Activities and Finance pages; their old addresses redirect here (next.config.ts). The tab is in
 * the address (?tab=funding), so links from Needs attention open the right one, and remembered between visits.
 */

type Tab = "trades" | "funding";
const TABS: { value: Tab; label: string }[] = [
  { value: "trades", label: "Trades" },
  { value: "funding", label: "Deposits & fees" },
];

function Operations() {
  const t = useT();
  const router = useRouter();
  const fromUrl = useSearchParams().get("tab");
  // The address wins (a link to ?tab=funding), else the tab you last had open.
  const [saved, setSaved] = useStoredState<{ tab: Tab }>("olivia.investing.operations.tab", { tab: "trades" });
  const isTab = (v: string | null): v is Tab => TABS.some((x) => x.value === v);
  const tab: Tab = isTab(fromUrl) ? fromUrl : isTab(saved.tab) ? saved.tab : "trades";
  const pick = (next: Tab) => {
    setSaved({ tab: next });
    router.replace(`/investing/operations?tab=${next}`, { scroll: false });
  };
  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-full border border-black/10 bg-white p-0.5" role="tablist" aria-label={t("Operations")}>
        {TABS.map((x) => (
          <button
            key={x.value}
            type="button"
            role="tab"
            aria-selected={tab === x.value}
            onClick={() => pick(x.value)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${tab === x.value ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
          >
            {t(x.label)}
          </button>
        ))}
      </div>
      {tab === "trades" ? <TradesTab /> : <FundingTab />}
    </div>
  );
}

export default function InvestingOperationsPage() {
  // The tab is read from the address, which a statically built page can only do inside Suspense.
  return (
    <Suspense>
      <Operations />
    </Suspense>
  );
}
