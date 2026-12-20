"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RequireAuth } from "@/components/auth/require-auth";
import { CalendarIcon } from "@/components/layout/icons";
import { BY_MONTH_HREF, ROADMAPS, ROADMAPS_YEAR } from "@/features/life/roadmaps";
import { useT } from "@/lib/i18n";

const tab = (active: boolean) =>
  `flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${active ? "bg-ink text-paper shadow-sm" : "text-ink-2 hover:bg-surface hover:text-ink"}`;

export default function RoadmapsLayout({ children }: { children: React.ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  return (
    <RequireAuth>
      <div className="mx-auto max-w-5xl space-y-5">
        <div>
          <h1 className="text-3xl font-semibold text-ink">
            {t("Roadmaps")} <span className="font-normal tabular-nums text-subtle">{ROADMAPS_YEAR}</span>
          </h1>
          <p className="mt-1 text-sm text-muted">{t("The year laid out as steps to tick: the main plan, AI, fullstack, sport, cooking and Romanian.")}</p>
        </div>
        {/* The month view gathers the roadmaps after it, so it stands apart from them. */}
        <nav className="flex w-fit max-w-full flex-wrap items-center gap-1 rounded-3xl border border-black/5 bg-white/80 p-1 shadow-card" aria-label={t("Roadmaps")}>
          <Link href={BY_MONTH_HREF} aria-current={pathname === BY_MONTH_HREF ? "page" : undefined} className={tab(pathname === BY_MONTH_HREF)}>
            <CalendarIcon className="h-4 w-4" />
            {t("By month")}
          </Link>
          <span className="mx-1 h-5 w-px bg-black/10" aria-hidden />
          {ROADMAPS.map(({ def, href }) => (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className={tab(pathname === href)}>
              {t(def.label)}
            </Link>
          ))}
        </nav>
        {children}
      </div>
    </RequireAuth>
  );
}
