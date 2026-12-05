import type { Subcategory } from "@/state/categories-store";

/**
 * Single source of truth for Investing page names and links, used by the sidebar, the Stocks tab bar
 * and the "Investing page order" control. Order comes from the user's investing subcategories (DB),
 * so reordering applies everywhere; labels always come from here.
 */
export type InvestingNavItem = { slug: string; label: string; href: string; groupStart?: boolean };

const PAGES: Record<string, Omit<InvestingNavItem, "slug">> = {
  total: { label: "Net worth", href: "/investing/total" },
  dashboard: { label: "Overview", href: "/investing/dashboard" },
  table: { label: "Portfolio", href: "/investing/holdings" },
  finance: { label: "Finance", href: "/investing/finance" },
  picking: { label: "Watchlist", href: "/investing/picking" },
  activities: { label: "Activities", href: "/investing/activities" },
  analytics: { label: "Analytics", href: "/investing/analytics" },
  calendar: { label: "Calendar", href: "/investing/calendar" },
  notes: { label: "Notes", href: "/investing/notes" },
  crypto: { label: "Crypto", href: "/investing/crypto" },
};

/**
 * The menu reads as groups: the stocks you hold and watch, where the money went, everything you own, then notes.
 * Your order applies inside a group; a page never leaves its group, so the menu keeps that shape.
 * Also the order used before subcategories load (and for any built-in page missing from the DB).
 */
const GROUPS: readonly (readonly string[])[] = [
  ["dashboard", "table", "picking", "calendar"],
  ["finance", "activities", "analytics"],
  ["crypto", "total"],
  ["notes"],
];
const DEFAULT_INVESTING_ORDER = GROUPS.flat();
const groupOf = (slug: string) => GROUPS.findIndex((g) => g.includes(slug));

/** The group a page sits in (custom pages come after every group), for the reorder screen. */
export function investingGroupOf(slug: string): number {
  const i = groupOf(slug);
  return i < 0 ? GROUPS.length : i;
}

export function isBuiltInInvestingPage(slug: string): boolean {
  return slug in PAGES;
}

/** Link for an investing subcategory: built-in pages have their own route, custom ones live under /c/investing. */
export function investingPageHref(slug: string): string {
  return PAGES[slug]?.href ?? `/c/investing/${slug}`;
}

export function investingPageLabel(slug: string, fallback: string): string {
  return PAGES[slug]?.label ?? fallback;
}

/**
 * Built-in pages by group, in the user's order inside each; any built-in page absent from `subs` is appended
 * in default order. `groupStart` marks the first page of every group after the first.
 */
export function investingNavItems(subs: Subcategory[]): InvestingNavItem[] {
  const ordered = subs.map((s) => s.slug).filter(isBuiltInInvestingPage);
  for (const slug of DEFAULT_INVESTING_ORDER)
    if (!ordered.includes(slug)) ordered.push(slug);
  const sorted = [...ordered].sort((a, b) => investingGroupOf(a) - investingGroupOf(b)); // stable: keeps your order
  return sorted.map((slug, i) => ({
    slug,
    ...PAGES[slug]!,
    groupStart: i > 0 && investingGroupOf(slug) !== investingGroupOf(sorted[i - 1]!),
  }));
}

/** Your investing pages, built-in and custom, in menu order: what the reorder screen shows. */
export function sortInvestingPages<T extends { slug: string }>(subs: T[]): T[] {
  return [...subs].sort((a, b) => investingGroupOf(a.slug) - investingGroupOf(b.slug));
}
