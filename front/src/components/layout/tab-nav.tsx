"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useState } from "react";
import { BottomSheet, CheckIcon } from "@/components/layout/bottom-sheet";
import {
  investingTabPillActive,
  investingTabPillIdle,
} from "@/features/investing/ui/investing-classes";
import { useT } from "@/lib/i18n";

/**
 * `count`, when given, follows the label in a quieter tone: how many titles the tab holds.
 * `groupStart` puts a thin rule before the tab, so a long row reads as groups (the types of title, then the pages).
 * `news` is something new waiting on that page (fresh vacancies): an accent pill, with `newsLabel` read out for it.
 */
export type TabNavItem = {
  href: string;
  label: string;
  active: boolean;
  count?: number;
  groupStart?: boolean;
  news?: number;
  newsLabel?: string;
};

function News({ tab }: { tab: TabNavItem }) {
  if (!tab.news) return null;
  return (
    <span className="ml-1.5 inline-flex min-w-[1.25rem] justify-center rounded-full bg-accent px-1.5 text-[11px] font-semibold tabular-nums text-on-strong">
      <span aria-hidden>{tab.news}</span>
      <span className="sr-only">{tab.newsLabel ?? tab.news}</span>
    </span>
  );
}

/**
 * A section's tabs. Wider screens: a row of pills. Phones: one button with the current tab that opens
 * a bottom sheet listing every tab, instead of a row you have to swipe through.
 * `label`s and `title` are already translated.
 */
export function TabNav({ tabs, title }: { tabs: TabNavItem[]; title: string }) {
  const t = useT();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  const current = tabs.find((x) => x.active);
  // Navigating (picking a tab, or the back button) closes the sheet.
  const isOpen = open && openedAt === pathname;

  return (
    <>
      <nav className="hidden flex-wrap gap-2 border-b border-black/5 pb-3 sm:flex" aria-label={title}>
        {tabs.map((tab) => (
          <Fragment key={tab.href}>
            {tab.groupStart ? <span aria-hidden className="mx-1 w-px self-stretch bg-black/10" /> : null}
            <Link
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={tab.active ? investingTabPillActive : investingTabPillIdle}
            >
              {tab.label}
              {tab.count ? <span className="ml-1.5 tabular-nums opacity-60">{tab.count}</span> : null}
              <News tab={tab} />
            </Link>
          </Fragment>
        ))}
      </nav>

      <div className="border-b border-black/5 pb-3 sm:hidden">
        <button
          type="button"
          onClick={() => {
            setOpenedAt(pathname);
            setOpen(true);
          }}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white px-4 py-2.5 text-left shadow-lift active:bg-surface"
        >
          <span className="min-w-0">
            <span className="block text-[11px] text-subtle">{title}</span>
            <span className="block truncate text-sm font-semibold text-ink">{current?.label ?? t("Choose a page")}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-subtle">
            {tabs.length}
            <svg viewBox="0 0 16 16" className="h-4 w-4 text-ink" aria-hidden>
              <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>
      </div>

      {isOpen ? (
        <BottomSheet title={title} onClose={() => setOpen(false)}>
          {(close) => (
            <ul className="space-y-1">
              {tabs.map((tab) => (
                <li key={tab.href} className={tab.groupStart ? "mt-1 border-t border-black/5 pt-1" : undefined}>
                  <Link
                    href={tab.href}
                    aria-current={tab.active ? "page" : undefined}
                    onClick={() => tab.active && close()}
                    className={`flex items-center justify-between rounded-xl px-3 py-3 text-[15px] ${
                      tab.active ? "bg-ink font-semibold text-paper" : "text-ink active:bg-black/5"
                    }`}
                  >
                    <span>
                      {tab.label}
                      {tab.count ? <span className="ml-1.5 tabular-nums opacity-60">{tab.count}</span> : null}
                      <News tab={tab} />
                    </span>
                    {tab.active ? <CheckIcon /> : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </BottomSheet>
      ) : null}
    </>
  );
}
