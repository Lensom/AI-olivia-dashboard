"use client";

import { TabNav } from "@/components/layout/tab-nav";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AttentionStrip } from "@/features/investing/attention-strip";
import { PortfolioChat } from "@/features/investing/chat/portfolio-chat";
import { investingNavItems } from "@/features/investing/nav";
import {
  investingPageStack,
  investingToolbarBtn,
} from "@/features/investing/ui/investing-classes";
import { useT } from "@/lib/i18n";
import { useCategories } from "@/state/categories-store";

function stockTabActive(pathname: string, href: string): boolean {
  if (href === "/investing/dashboard") {
    return pathname === "/investing/dashboard";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function InvestingLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { categories, subcategoriesByCategoryId } = useCategories();
  const t = useT();
  // Same names and order as the sidebar. Crypto and Total are separate workspaces, not Stocks tabs.
  const stockTabs = useMemo(() => {
    const investing = categories.find((c) => c.slug === "investing");
    const subs = investing ? (subcategoriesByCategoryId[investing.id] ?? []) : [];
    return investingNavItems(subs).filter((item) => item.slug !== "crypto" && item.slug !== "total");
  }, [categories, subcategoriesByCategoryId]);

  if (pathname === "/investing/pages" || pathname.startsWith("/investing/crypto") || pathname.startsWith("/investing/total")) {
    return (
      <>
        {children}
        <PortfolioChat />
      </>
    );
  }

  return (
    <RequireAuth>
      <div className={investingPageStack}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold text-ink">{t("Stocks")}</h1>
            <p className="mt-1.5 max-w-2xl text-sm text-muted">
              {t("Equities: live quotes, target weights, trade history, refills, and research buckets — same tab pattern as Crypto.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/investing/crypto" className={investingToolbarBtn}>
              {t("Crypto")}
            </Link>
            <Link href="/investing/pages" className={investingToolbarBtn}>
              {t("Investing pages")}
            </Link>
          </div>
        </div>

        <TabNav
          title={t("Stocks workspace")}
          tabs={stockTabs.map((tab) => ({
            href: tab.href,
            label: t(tab.label),
            active: stockTabActive(pathname, tab.href),
            groupStart: tab.groupStart,
          }))}
        />

        {/* Overview is where Investing starts, so what needs your attention opens it. */}
        {pathname === "/investing/dashboard" ? <AttentionStrip /> : null}

        {children}
      </div>
      <PortfolioChat />
    </RequireAuth>
  );
}
