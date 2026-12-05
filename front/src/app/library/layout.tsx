"use client";

import { TabNav } from "@/components/layout/tab-nav";
import { usePathname } from "next/navigation";
import { RequireAuth } from "@/components/auth/require-auth";
import { LIBRARY_EXTRA_PAGES, LIBRARY_KINDS } from "@/features/library/nav";
import {
  investingPageStack,
} from "@/features/investing/ui/investing-classes";
import { useT } from "@/lib/i18n";
import { LibraryProvider, useLibrary } from "@/state/library-store";

const TABS = [
  { href: "/library", label: "Overview", kind: null },
  ...LIBRARY_KINDS.map((k) => ({ href: `/library/${k.slug}`, label: k.label, kind: k.kind })),
  ...LIBRARY_EXTRA_PAGES.map((p) => ({ href: `/library/${p.slug}`, label: p.label, kind: null })),
];

/** The title and tabs. Inside the provider, so each type's tab can say how many titles it holds. */
function LibraryHeader() {
  const pathname = usePathname();
  const t = useT();
  const { items } = useLibrary();
  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold text-ink">
          {t(TABS.find((x) => x.href !== "/library" && pathname.startsWith(x.href))?.label ?? "Everything you've read")}
        </h1>
      </div>
      <TabNav
        title={t("Library")}
        tabs={TABS.map((tab) => ({
          href: tab.href,
          label: t(tab.label),
          active: pathname === tab.href,
          count: tab.kind ? items.filter((x) => x.kind === tab.kind).length : undefined,
          // Overview | the types of title | the pages about all of them.
          groupStart: tab.href === TABS[1].href || tab.href === `/library/${LIBRARY_EXTRA_PAGES[0].slug}`,
        }))}
      />
    </>
  );
}

export default function LibraryLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <LibraryProvider>
        <div className={investingPageStack}>
          <LibraryHeader />
          {children}
        </div>
      </LibraryProvider>
    </RequireAuth>
  );
}
