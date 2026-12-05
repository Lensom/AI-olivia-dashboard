"use client";

import { TabNav } from "@/components/layout/tab-nav";
import { usePathname } from "next/navigation";
import { RequireAuth } from "@/components/auth/require-auth";
import { CINEMA_EXTRA_PAGES, CINEMA_KINDS } from "@/features/cinema/nav";
import {
  investingPageStack,
} from "@/features/investing/ui/investing-classes";
import { useT } from "@/lib/i18n";
import { CinemaProvider, useCinema } from "@/state/cinema-store";
import { RatePrompt } from "@/features/cinema/rate-prompt";

const TABS = [
  { href: "/cinematography", label: "Overview", kind: null },
  ...CINEMA_KINDS.map((k) => ({ href: `/cinematography/${k.slug}`, label: k.label, kind: k.kind })),
  ...CINEMA_EXTRA_PAGES.map((p) => ({ href: `/cinematography/${p.slug}`, label: p.label, kind: null })),
];

/** The title and tabs. Inside the provider, so each type's tab can say how many titles it holds. */
function CinemaHeader() {
  const pathname = usePathname();
  const t = useT();
  const { items } = useCinema();
  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold text-ink">
          {t(TABS.find((x) => x.href !== "/cinematography" && pathname.startsWith(x.href))?.label ?? "Everything you've watched")}
        </h1>
      </div>
      <TabNav
        title={t("Cinematography")}
        tabs={TABS.map((tab) => ({
          href: tab.href,
          label: t(tab.label),
          active: pathname === tab.href,
          count: tab.kind ? items.filter((x) => x.kind === tab.kind).length : undefined,
          // Overview | the types of title | the pages about all of them.
          groupStart: tab.href === TABS[1].href || tab.href === `/cinematography/${CINEMA_EXTRA_PAGES[0].slug}`,
        }))}
      />
    </>
  );
}

export default function CinematographyLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <CinemaProvider>
        <div className={investingPageStack}>
          <CinemaHeader />
          {children}
        </div>
        <RatePrompt />
      </CinemaProvider>
    </RequireAuth>
  );
}
