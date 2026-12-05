"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import {
  checklistCount,
  exportRoadmap,
  mergeGroups,
  newId,
  percent,
  sortYears,
  unfinished,
  type Plans,
  type Roadmap,
  type Year,
} from "@/features/life/plans/types";
import { InlineEdit, Menu } from "@/features/shared/inline-edit";
import { apiFetch } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";
import { btn, card, chip, primary } from "@/features/life/plans/ui";
import { ChecklistView } from "@/features/life/plans/checklist";
import { RoadmapImportDialog, RoadmapView } from "@/features/life/plans/roadmap";
import { PasteDialog } from "@/features/life/plans/paste";

const YEAR_KEY = "olivia.plans.year";
const VIEW_KEY = "olivia.plans.view";

type View = "checklist" | "roadmap";

function PlansPage() {
  const t = useT();
  const { token } = useAuth();
  const [data, setData] = useState<Plans>({ years: [] });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; open?: string } | null>(null);
  const [selected, setSelected] = useState<string | null>(() => (typeof window === "undefined" ? null : window.localStorage.getItem(YEAR_KEY)));
  const [view, setView] = useState<View>(() => (typeof window !== "undefined" && window.localStorage.getItem(VIEW_KEY) === "checklist" ? "checklist" : "roadmap"));
  const [pasting, setPasting] = useState(false);
  const [importingRoadmap, setImportingRoadmap] = useState(false);
  const [addingYear, setAddingYear] = useState(false);
  const [renamingYear, setRenamingYear] = useState(false);
  const latest = useRef<Plans>({ years: [] });

  useEffect(() => {
    if (!token) return;
    apiFetch<Plans>("/life/plans", { token })
      .then((d) => {
        latest.current = { years: d.years };
        setData(latest.current);
      })
      .catch(() => setError("Could not load your plans. Is the backend running?"))
      .finally(() => setLoaded(true));
  }, [token]);

  /** Applies a change right away and saves it; puts the plans back if saving fails. */
  const edit = (change: (d: Plans) => Plans) => {
    const prev = latest.current;
    const next = change(prev);
    latest.current = next;
    setData(next);
    apiFetch("/life/plans", { token: token ?? undefined, method: "PUT", body: JSON.stringify(next) })
      .then(() => setError(null))
      .catch(() => {
        if (latest.current === next) {
          latest.current = prev;
          setData(prev);
        }
        setError("Could not save — the change was undone.");
      });
  };

  const years = useMemo(() => sortYears(data.years), [data]);
  const year = years.find((y) => y.id === selected) ?? years.find((y) => y.year === new Date().getFullYear()) ?? years[0] ?? null;
  // A year without a roadmap always shows its checklist; the choice is kept for the years that have one.
  const shown: View = year?.roadmap ? view : "checklist";
  const suggestedYear = String(Math.max(new Date().getFullYear() + 1, ...data.years.map((y) => y.year + 1)));

  const select = (id: string) => {
    setSelected(id);
    setRenamingYear(false);
    window.localStorage.setItem(YEAR_KEY, id);
  };
  const pickView = (v: View) => {
    setView(v);
    window.localStorage.setItem(VIEW_KEY, v);
  };
  const editYear = (id: string, change: (y: Year) => Year) => edit((d) => ({ years: d.years.map((y) => (y.id === id ? change(y) : y)) }));

  const addYear = (raw: string) => {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1900 || n > 2200) return setError("A year is a number like 2027.");
    const existing = data.years.find((y) => y.year === n);
    if (existing) return select(existing.id);
    const id = newId();
    edit((d) => ({ years: [...d.years, { id, year: n, title: "", groups: [], roadmap: null }] }));
    select(id);
  };

  /** Copies what's still open in a year's checklist into the next one, into groups of the same name. */
  const carryOver = (from: Year) => {
    const next = from.year + 1;
    const open = unfinished(from.groups);
    if (!open.length) return setNotice({ text: t("Everything in {year} is done: nothing to move.", { year: from.year }) });
    const target = latest.current.years.find((y) => y.year === next);
    const { groups, added } = mergeGroups(target?.groups ?? [], open);
    if (!added) return setNotice({ text: t("Everything still open is already in {year}.", { year: next }), open: target?.id });
    const id = target?.id ?? newId();
    edit((d) => (target ? { years: d.years.map((y) => (y.id === id ? { ...y, groups } : y)) } : { years: [...d.years, { id, year: next, title: "", groups, roadmap: null }] }));
    setNotice({ text: t("Moved {n} unfinished goals to {year}.", { n: added, year: next }), open: id });
  };

  const download = (r: Roadmap, n: number) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(exportRoadmap(r), null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `roadmap-${n}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="text-3xl font-semibold text-ink">{t("Plans")}</h1>
          <p className="mt-1 text-sm text-muted">
            {loaded && year && checklistCount(year.groups).total
              ? `${year.year}: ${t("{done} of {total} done", checklistCount(year.groups))}`
              : t("Goals for each year, to tick off. A year can also have a roadmap, month by month.")}
          </p>
        </div>
        {loaded ? (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setPasting(true)} className={btn}>
              {t("Paste from Notes")}
            </button>
            {addingYear ? (
              <div className="w-28">
                <InlineEdit value={suggestedYear} label={t("Which year?")} inputMode="numeric" max={4} fresh onSave={addYear} onClose={() => setAddingYear(false)} />
              </div>
            ) : (
              <button type="button" onClick={() => setAddingYear(true)} className={primary}>
                + {t("New year")}
              </button>
            )}
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800" role="alert">
          {t(error)}
        </p>
      ) : null}
      {notice ? (
        <p className="flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900" role="status">
          {notice.text}
          {notice.open ? (
            <button
              type="button"
              className="font-medium underline"
              onClick={() => {
                select(notice.open!);
                pickView("checklist");
                setNotice(null);
              }}
            >
              {t("Open it")}
            </button>
          ) : null}
          <button type="button" onClick={() => setNotice(null)} className="ml-auto text-emerald-900/60 hover:text-emerald-900" aria-label={t("Close")}>
            ✕
          </button>
        </p>
      ) : null}

      {!loaded ? (
        <p className="text-sm text-subtle">{t("Loading…")}</p>
      ) : !year ? (
        <div className={`${card} space-y-3 p-6 text-sm text-muted`}>
          <p>{t("No plans yet. Paste a yearly note from your phone, or start a year here.")}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setPasting(true)} className={btn}>
              {t("Paste from Notes")}
            </button>
            <button type="button" onClick={() => setAddingYear(true)} className={btn}>
              + {t("New year")}
            </button>
          </div>
        </div>
      ) : (
        <>
          <nav className="scroll-row flex gap-2 overflow-x-auto pb-1" aria-label={t("Years")}>
            {years.map((y) => {
              const p = percent(checklistCount(y.groups));
              const on = y.id === year.id;
              // Years gone by look like an archive; this year and the ones ahead stand out.
              const old = y.year < new Date().getFullYear();
              return (
                <button
                  key={y.id}
                  type="button"
                  onClick={() => select(y.id)}
                  aria-pressed={on}
                  className={`flex w-[84px] shrink-0 flex-col gap-1.5 rounded-xl border px-3 py-2 text-left ${on ? "border-ink bg-ink text-paper" : old ? "border-black/5 bg-white/50 text-subtle hover:bg-white" : "border-black/10 bg-white text-ink hover:bg-surface"}`}
                >
                  <span className="flex items-baseline justify-between gap-1">
                    <span className="text-sm font-semibold">{y.year}</span>
                    <span className="text-[11px] tabular-nums opacity-70">{p}%</span>
                  </span>
                  <span className={`block h-1 overflow-hidden rounded-full ${on ? "bg-white/20" : "bg-black/5"}`}>
                    <span className={`block h-full rounded-full ${on ? "bg-emerald-400" : "bg-emerald-600"} ${old && !on ? "opacity-50" : ""}`} style={{ width: `${p}%` }} />
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            {year.roadmap ? (
              <div className="flex gap-1.5" role="group" aria-label={t("View")}>
                {(
                  [
                    ["checklist", t("Checklist")],
                    ["roadmap", t("Roadmap")],
                  ] as const
                ).map(([v, label]) => (
                  <button key={v} type="button" onClick={() => pickView(v)} aria-pressed={shown === v} className={chip(shown === v)}>
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <button type="button" onClick={() => setImportingRoadmap(true)} className={chip(false)}>
                + {t("Roadmap")}
              </button>
            )}
            {renamingYear ? (
              <div className="min-w-0 flex-1 basis-60">
                <InlineEdit
                  value={year.title}
                  label={t("Title of the year")}
                  placeholder={t("Title of the year")}
                  max={150}
                  allowEmpty
                  onSave={(v) => editYear(year.id, (y) => ({ ...y, title: v }))}
                  onClose={() => setRenamingYear(false)}
                />
              </div>
            ) : null}
            <span className="ml-auto">
              <Menu
                label={t("Year actions")}
                buttonClass="flex h-8 items-center gap-1 rounded-full border border-black/10 bg-white px-3 text-sm text-ink-2 hover:bg-surface aria-expanded:bg-surface"
                items={[
                  { label: t("Title of the year"), onClick: () => setRenamingYear(true) },
                  { label: t("Move unfinished to {year}", { year: year.year + 1 }), onClick: () => carryOver(year) },
                  { label: t("Export JSON"), onClick: () => year.roadmap && download(year.roadmap, year.year), hidden: !year.roadmap },
                  { label: t("Import JSON"), onClick: () => setImportingRoadmap(true), hidden: !year.roadmap },
                  {
                    label: t("Delete roadmap"),
                    danger: true,
                    hidden: !year.roadmap,
                    onClick: () => window.confirm(t("Delete the roadmap of {year}? The checklist stays.", { year: year.year })) && editYear(year.id, (y) => ({ ...y, roadmap: null })),
                  },
                  {
                    label: t("Delete year"),
                    danger: true,
                    onClick: () => window.confirm(t("Delete {year} with its checklist and roadmap?", { year: year.year })) && edit((d) => ({ years: d.years.filter((y) => y.id !== year.id) })),
                  },
                ]}
              />
            </span>
          </div>

          {shown === "roadmap" && year.roadmap ? (
            <RoadmapView key={year.id} year={year.year} roadmap={year.roadmap} onChange={(change) => editYear(year.id, (y) => (y.roadmap ? { ...y, roadmap: change(y.roadmap) } : y))} />
          ) : (
            <ChecklistView key={year.id} year={year} years={data.years} onChange={(change) => editYear(year.id, (y) => ({ ...y, groups: change(y.groups) }))} onPaste={() => setPasting(true)} />
          )}
        </>
      )}

      {pasting ? (
        <PasteDialog
          years={data.years}
          defaultYear={year?.year ?? new Date().getFullYear()}
          onClose={() => setPasting(false)}
          onImport={(n, title, groups, replace) => {
            const existing = latest.current.years.find((y) => y.year === n);
            const id = existing?.id ?? newId();
            edit((d) =>
              existing
                ? { years: d.years.map((y) => (y.id === id ? { ...y, title: y.title || title, groups: replace ? groups : [...y.groups, ...groups] } : y)) }
                : { years: [...d.years, { id, year: n, title, groups, roadmap: null }] },
            );
            select(id);
            pickView("checklist");
            setPasting(false);
          }}
        />
      ) : null}
      {importingRoadmap && year ? (
        <RoadmapImportDialog
          year={year}
          onClose={() => setImportingRoadmap(false)}
          onImport={(roadmap) => {
            editYear(year.id, (y) => ({ ...y, roadmap }));
            pickView("roadmap");
            setImportingRoadmap(false);
          }}
        />
      ) : null}
    </div>
  );
}

export default function PlansRoutePage() {
  return (
    <RequireAuth>
      <PlansPage />
    </RequireAuth>
  );
}
