"use client";

import { TabNav } from "@/components/layout/tab-nav";
import { usePathname } from "next/navigation";
import { useJobsNews } from "@/features/life/career/jobs-news";
import { LIFE_PAGES } from "@/features/life/nav";
import { useT } from "@/lib/i18n";

export default function LifeLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const t = useT();
  // New vacancies worth a look show on Career, where Jobs now lives.
  const news = useJobsNews();
  const role = LIFE_PAGES.find((p) => pathname === `/life/${p.slug}` || pathname.startsWith(`/life/${p.slug}/`))?.role;
  return (
    <div className="space-y-5">
      <TabNav
        title={t("Life")}
        tabs={LIFE_PAGES.map((p) => ({
          href: `/life/${p.slug}`,
          label: t(p.label),
          active: pathname === `/life/${p.slug}` || pathname.startsWith(`/life/${p.slug}/`),
          groupStart: p.groupStart,
          news: p.slug === "career" ? news : undefined,
          newsLabel: t("{n} new worth a look", { n: news }),
        }))}
      />
      {role ? <p className="-mt-2 text-xs text-subtle">{t(role)}</p> : null}
      {children}
    </div>
  );
}
