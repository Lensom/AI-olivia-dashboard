"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { categoryHref } from "@/lib/category-href";
import { useT } from "@/lib/i18n";

export default function SubcategoryPage() {
  const { slug, subslug } = useParams<{ slug: string; subslug: string }>();
  const t = useT();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-semibold text-ink">{subslug}</h1>
        <p className="mt-1.5 text-sm text-muted">
          {t("Under category")} <span className="font-medium text-ink">{slug}</span>.
        </p>
      </div>

      <div className="rounded-2xl border border-black/5 bg-white/90 p-5 shadow-card">
        <p className="text-sm font-semibold text-ink">{t("Coming soon")}</p>
        <p className="mt-2 text-sm text-muted">{t("This is a placeholder page for a custom subcategory.")}</p>
      </div>

      <Link
        href={categoryHref(slug)}
        className="inline-flex rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-medium text-ink-2 hover:bg-surface"
      >
        {t("Back")}
      </Link>
    </div>
  );
}
