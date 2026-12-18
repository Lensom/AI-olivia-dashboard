"use client";

import {  } from "@/components/layout/icons";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { defaultIcon, emptyTable, type PageKind } from "@/features/pages/types";
import { useLocale, useT } from "@/lib/i18n";
import { usePages } from "@/state/pages-store";
import { SkeletonRows } from "@/components/skeleton";

export default function LifeHome() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const { pages, childrenOf, create, isLoaded } = usePages();
  const top = childrenOf(null);
  const recent = [...pages].sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? "")).slice(0, 8);

  async function add(kind: PageKind) {
    const p = await create({ parent_id: null, kind, content: kind === "table" ? emptyTable(t) : null });
    router.push(`/pages/${p.id}`);
  }

  return (
    <div className="mx-auto max-w-[900px] space-y-8">
      <div>
        <p className="text-6xl leading-none">🧬</p>
        <h1 className="mt-3 text-4xl font-bold text-ink">{t("Life")}</h1>
        <p className="mt-2 text-sm text-muted">
          {t("Notes, plans and lists about everything: learning, goals, family, purchases. Articles work like Notion — type “/” for headings, lists, quotes, tables; tables have columns, sums and sections.")}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => void add("doc")} className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper hover:bg-ink-soft">
            {t("New page")}
          </button>
          <button type="button" onClick={() => void add("table")} className="rounded-full border border-black/10 bg-white px-4 py-2 text-sm font-medium text-ink-2 hover:bg-surface">
            {t("New table")}
          </button>
        </div>
      </div>

      {!isLoaded ? (
        <SkeletonRows />
      ) : !pages.length ? (
        <div className="rounded-2xl border border-dashed border-black/10 px-6 py-10 text-center text-sm text-muted">
          {t("No pages yet. Start with an article like “Financial rules” or a table like “Purchases”. Pages can hold subpages, as deep as you like.")}
        </div>
      ) : (
        <>
          <section>
            <h2 className="mb-2 text-xs font-medium text-subtle">{t("Pages")}</h2>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {top.map((p) => {
                const kids = childrenOf(p.id).length;
                return (
                  <li key={p.id}>
                    <Link href={`/pages/${p.id}`} className="flex items-center gap-3 rounded-xl border border-black/5 bg-surface px-3 py-2.5 transition hover:bg-sunken">
                      <span aria-hidden className="text-2xl">
                        {p.icon || defaultIcon(p.kind)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{p.title || t("Untitled")}</span>
                        <span className="block text-[11px] text-subtle">
                          {p.kind === "table" ? t("Table") : t("Page")}
                          {kids ? ` · ${t("{n} subpages", { n: kids })}` : ""}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
          <section>
            <h2 className="mb-2 text-xs font-medium text-subtle">{t("Recently edited")}</h2>
            <ul className="divide-y divide-black/5">
              {recent.map((p) => (
                <li key={p.id}>
                  <Link href={`/pages/${p.id}`} className="flex items-center gap-2 px-1 py-2 text-sm hover:bg-surface">
                    <span aria-hidden>{p.icon || defaultIcon(p.kind)}</span>
                    <span className="min-w-0 flex-1 truncate text-ink-soft">{p.title || t("Untitled")}</span>
                    <span className="shrink-0 text-xs tabular-nums text-subtle">
                      {p.updated_at ? new Date(p.updated_at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
