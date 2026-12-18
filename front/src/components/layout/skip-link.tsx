"use client";

import { useT } from "@/lib/i18n";

/** The first thing Tab reaches: jumps past the header and the menu to the page itself. Hidden until focused. */
export function SkipLink() {
  const t = useT();
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-paper"
    >
      {t("Skip to content")}
    </a>
  );
}
