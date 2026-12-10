"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RequireAuth } from "@/components/auth/require-auth";
import { ROADMAPS } from "@/features/life/roadmaps";
import { useT } from "@/lib/i18n";

export default function RoadmapsLayout({ children }: { children: React.ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  return (
    <RequireAuth>
      <div className="mx-auto max-w-5xl space-y-5">
        <div>
          <h1 className="text-3xl font-semibold text-ink">{t("Roadmaps")}</h1>
          <p className="mt-1 text-sm text-muted">{t("Long plans laid out as steps to tick: the year 2027, sport, cooking and Romanian.")}</p>
        </div>
        <nav className="flex flex-wrap gap-1.5" aria-label={t("Roadmaps")}>
          {ROADMAPS.map(({ def, href }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${active ? "bg-ink text-paper" : "border border-black/10 bg-white text-ink-2 hover:bg-surface"}`}
              >
                {t(def.label)}
              </Link>
            );
          })}
        </nav>
        {children}
      </div>
    </RequireAuth>
  );
}
