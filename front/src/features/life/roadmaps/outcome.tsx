"use client";

/*
 * Roadmaps → By month: what the month gives if its plan is done (outcomes.ts), under the month's progress, so the
 * reason for the month's work is the first thing seen. Its Improvements are read live from Life → Improvements, with
 * their status there; one the month completes can be marked achieved here, and it is saved to that list.
 */

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronIcon } from "@/components/layout/icons";
import { statusMeta, type Improvements, type Status } from "@/features/life/improvements/types";
import { OUTCOMES } from "@/features/life/roadmaps/outcomes";
import { apiFetch } from "@/lib/api";
import { useLocale, useT } from "@/lib/i18n";

const OPEN_KEY = "olivia.roadmaps.outcome";
const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";

/** The owner's Improvements, loaded once, with a status change saved whole as the Improvements page does. */
function useImprovements(token: string | null) {
  const [doc, setDoc] = useState<Improvements | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!token) return;
    let alive = true;
    apiFetch<Improvements>("/life/improvements", { token })
      .then((d) => alive && setDoc({ sections: d.sections ?? [] }))
      .catch(() => alive && setError("Could not load Improvements."));
    return () => {
      alive = false;
    };
  }, [token]);

  const setStatus = (id: string, status: Status) => {
    if (!doc) return;
    const prev = doc;
    const now = new Date().toISOString();
    const next: Improvements = {
      sections: doc.sections.map((s) => ({
        ...s,
        groups: s.groups.map((g) => ({ ...g, items: g.items.map((i) => (i.id === id ? { ...i, status, changed_at: now } : i)) })),
      })),
    };
    setDoc(next);
    apiFetch("/life/improvements", { token: token ?? undefined, method: "PUT", body: JSON.stringify(next) })
      .then(() => setError(null))
      .catch(() => {
        setDoc(prev);
        setError("Could not save — the change was undone.");
      });
  };
  return { doc, error, setStatus };
}

export function MonthOutcome({ monthKey, token }: { monthKey: string; token: string | null }) {
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = useState(() => typeof window === "undefined" || window.localStorage.getItem(OPEN_KEY) !== "0");
  const { doc, error, setStatus } = useImprovements(token);
  const outcome = OUTCOMES[monthKey];
  if (!outcome) return null;

  const month = new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-US", { month: "long", timeZone: "UTC" }).format(new Date(`${monthKey}-01T00:00:00Z`));
  const toggle = () => {
    setOpen(!open);
    window.localStorage.setItem(OPEN_KEY, open ? "0" : "1");
  };
  // Each link with its item and group from the list; ones no longer in it are left out.
  const linked = outcome.improvements.flatMap((l) => {
    for (const s of doc?.sections ?? []) for (const g of s.groups) for (const i of g.items) if (i.id === l.id) return [{ ...l, item: i, group: g }];
    return [];
  });
  const completes = outcome.improvements.filter((l) => l.will === "done").length;

  return (
    <section className={card} aria-label={t("If you see {month}'s plan through", { month })}>
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full items-center gap-2 text-left">
        <ChevronIcon className={`h-4 w-4 shrink-0 text-subtle transition-transform ${open ? "rotate-90" : ""}`} />
        <h2 className="text-base font-semibold text-ink">{t("If you see {month}'s plan through", { month })}</h2>
        {!open && completes ? <span className="ml-auto text-xs text-subtle">{t("Completes {n} in Improvements", { n: completes })}</span> : null}
      </button>
      {open ? (
        <div className="mt-3 grid gap-5 md:grid-cols-2">
          <div>
            <h3 className="mb-1.5 text-xs font-semibold text-muted">{t("What you'll have")}</h3>
            <ul className="space-y-1.5">
              {outcome.result.map((r) => (
                <li key={r} className="flex gap-2 text-sm leading-snug text-ink">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" aria-hidden />
                  {r}
                </li>
              ))}
            </ul>
          </div>
          {outcome.improvements.length ? (
            <div>
              <div className="mb-1.5 flex items-baseline gap-2">
                <h3 className="text-xs font-semibold text-muted">{t("From Improvements")}</h3>
                <Link href="/life/improvements" className="ml-auto text-xs font-medium text-ink-2 hover:text-ink">
                  {t("Improvements")} →
                </Link>
              </div>
              {error ? <p className="mb-1.5 text-xs text-rose-700">{t(error)}</p> : null}
              {!doc && !error ? <p className="text-sm text-subtle">{t("Loading…")}</p> : null}
              <ul className="space-y-1.5">
                {linked.map(({ id, will, via, item, group }) => {
                  const meta = statusMeta(item.status);
                  // Marking is offered where the month gets the item there: achieved for one it completes, started for
                  // one it moves along that hasn't begun.
                  const action: { label: string; to: Status } | null =
                    will === "done" && item.status !== "done" ? { label: "Mark achieved", to: "done" } : will === "step" && item.status === "todo" ? { label: "Start it", to: "in_progress" } : null;
                  return (
                    <li key={id} className="rounded-lg border border-black/5 bg-white px-3 py-2">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <span className="text-sm font-semibold text-ink">
                          {group.emoji ? `${group.emoji} ` : ""}
                          {group.title} · {item.name}
                        </span>
                        <span className={`rounded-full px-2 py-px text-[10.5px] font-semibold ${meta.pill}`}>{t(meta.label)}</span>
                        <span className={`ml-auto text-[11px] font-medium ${will === "done" ? "text-emerald-700" : "text-subtle"}`}>{t(will === "done" ? "completes it" : "a step closer")}</span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
                        <span>{via}</span>
                        {action ? (
                          <button type="button" onClick={() => setStatus(id, action.to)} className="ml-auto font-medium text-ink-2 hover:text-ink">
                            {t(action.label)}
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
