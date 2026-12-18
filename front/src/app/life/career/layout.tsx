"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RequireAuth } from "@/components/auth/require-auth";
import { useJobsNews } from "@/features/life/career/jobs-news";
import { weekFor } from "@/features/life/career/plan";
import { CareerProvider, stageIndex, useCareer } from "@/features/life/career/store";
import { useT } from "@/lib/i18n";
import { PageSkeleton } from "@/components/skeleton";

const TABS = [
  { href: "/life/career", label: "This week" },
  { href: "/life/career/plan", label: "Weekly plan" },
  { href: "/life/career/applications", label: "Applications" },
  { href: "/life/career/jobs", label: "Jobs" },
  { href: "/life/career/learning", label: "Learning" },
  { href: "/life/career/guide", label: "Cheat sheets" },
];

function Shell({ children }: { children: React.ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  const { data, loaded, error } = useCareer();
  // Under the title: which week of the plan this is, and how the applications are going.
  const now = weekFor(new Date().toISOString().slice(0, 10));
  const apps = data.applications.length;
  const interviewing = data.applications.filter((a) => stageIndex(a.stage) > 0).length;
  const standing = [
    now.state === "during" ? now.week.label : null,
    apps ? t("{n} applications", { n: apps }) : null,
    interviewing ? t("{n} past the first step", { n: interviewing }) : null,
  ].filter(Boolean);
  const news = useJobsNews();
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-3xl font-semibold text-ink">{t("Career")}</h1>
        <p className="mt-1 text-sm text-muted">
          {loaded && standing.length
            ? standing.join(" · ")
            : t("A Senior Frontend / Product Engineer offer from a sponsor in the Netherlands: the weekly plan, your applications and what to learn.")}
        </p>
      </div>
      <nav className="flex flex-wrap gap-1.5" aria-label={t("Career")}>
        {TABS.map((tab) => {
          const active = tab.href === "/life/career" ? pathname === tab.href : pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${active ? "bg-ink text-paper" : "border border-black/10 bg-white text-ink-2 hover:bg-surface"}`}
            >
              {t(tab.label)}
              {tab.href === "/life/career/jobs" && news ? (
                <span className="ml-1.5 rounded-full bg-accent px-1.5 text-[11px] font-semibold tabular-nums text-on-strong" aria-label={t("{n} new worth a look", { n: news })}>
                  {news}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800" role="alert">{t(error)}</p> : null}
      {loaded ? children : <PageSkeleton />}
    </div>
  );
}

export default function CareerLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <CareerProvider>
        <Shell>{children}</Shell>
      </CareerProvider>
    </RequireAuth>
  );
}
