"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import {
  carriedKey,
  carriedOver,
  checklistCount,
  emptyRoadmap,
  exportRoadmap,
  isFinished,
  isPast,
  mergeGroups,
  monthName,
  moveToNextMonth,
  newId,
  parseNote,
  percent,
  readRoadmap,
  roadmapCount,
  safeColor,
  shiftLine,
  sortYears,
  stepsCount,
  unfinished,
  type Group,
  type Item,
  type Plans,
  type Roadmap,
  type SubItem,
  type Year,
} from "@/features/life/plans/types";
import { InlineEdit, Menu } from "@/features/shared/inline-edit";
import { apiFetch } from "@/lib/api";
import { useLocale, useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";

const card = "rounded-2xl border border-black/5 bg-white/90 shadow-[0_8px_30px_rgba(18,16,13,0.05)]";
const field = "min-w-0 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-base outline-none focus:border-black/25 sm:text-sm";
const btn = "rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-sm font-medium text-[#3b352d] hover:bg-[#faf8f2]";
const primary = "rounded-full bg-[#1f1c17] px-3.5 py-1.5 text-sm font-medium text-[#f8f4eb] hover:bg-black disabled:opacity-40";
const chip = (on: boolean) =>
  `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${on ? "border-[#1f1c17] bg-[#1f1c17] text-[#f8f4eb]" : "border-black/10 bg-white text-[#3b352d] hover:bg-[#faf8f2]"}`;
const YEAR_KEY = "olivia.plans.year";
const VIEW_KEY = "olivia.plans.view";
// The roadmap scrolls to the current month once per visit, not every time its tab is opened.
const scrolledTo = new Set<number>();

type View = "checklist" | "roadmap";
type Step = Roadmap["months"][number]["steps"][number];

function Bar({ value }: { value: number }) {
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-black/5">
      <span className="block h-full rounded-full bg-emerald-600 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${value}%` }} />
    </span>
  );
}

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
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#8f8676]">{t("Life")}</p>
          <h1 className="mt-1.5 text-3xl font-semibold text-[#1f1c17]">{t("Plans")}</h1>
          <p className="mt-1 text-sm text-[#6f675b]">{t("Goals for each year, to tick off. A year can also have a roadmap, month by month.")}</p>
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
        <p className="text-sm text-[#8f8676]">{t("Loading…")}</p>
      ) : !year ? (
        <div className={`${card} space-y-3 p-6 text-sm text-[#6f675b]`}>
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
                  className={`flex w-[84px] shrink-0 flex-col gap-1.5 rounded-xl border px-3 py-2 text-left ${on ? "border-[#1f1c17] bg-[#1f1c17] text-[#f8f4eb]" : old ? "border-black/5 bg-white/50 text-[#8f8676] hover:bg-white" : "border-black/10 bg-white text-[#1f1c17] hover:bg-[#faf8f2]"}`}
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
                buttonClass="flex h-8 items-center gap-1 rounded-full border border-black/10 bg-white px-3 text-sm text-[#3b352d] hover:bg-[#faf8f2] aria-expanded:bg-[#faf8f2]"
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

// ---- Checklist ----

/** Changes one goal or sub-goal wherever it is; `null` removes it. */
function mapEntry(groups: Group[], id: string, change: (x: SubItem) => SubItem | null): Group[] {
  return groups.map((g) => ({
    ...g,
    items: g.items.flatMap((i): Item[] => {
      if (i.id === id) {
        const r = change(i);
        return r ? [{ ...i, ...r }] : [];
      }
      return [{ ...i, children: i.children.flatMap((c) => (c.id === id ? (change(c) ?? []) : [c])) }];
    }),
  }));
}

const HIDE_DONE_KEY = "olivia.plans.hideDone";

function ChecklistView({ year, years, onChange, onPaste }: { year: Year; years: Year[]; onChange: (change: (g: Group[]) => Group[]) => void; onPaste: () => void }) {
  const t = useT();
  const [addingGroup, setAddingGroup] = useState(false);
  const [hideDone, setHideDone] = useState(() => typeof window !== "undefined" && window.localStorage.getItem(HIDE_DONE_KEY) === "1");
  const count = checklistCount(year.groups);
  const carried = useMemo(() => carriedOver(years, year.year), [years, year.year]);
  const addGroup = (title: string) => onChange((g) => [...g, { id: newId(), title, items: [] }]);
  const toggleHide = () => {
    setHideDone(!hideDone);
    window.localStorage.setItem(HIDE_DONE_KEY, hideDone ? "0" : "1");
  };
  /** A goal (with its sub-goals) to the end of another group; a sub-goal goes there as a goal of its own. */
  const moveToGroup = (id: string, groupId: string) =>
    onChange((gs) => {
      let moving: Item | null = null;
      const without = gs.map((g) => ({
        ...g,
        items: g.items.flatMap((i): Item[] => {
          if (i.id === id) {
            moving = i;
            return [];
          }
          const child = i.children.find((c) => c.id === id);
          if (child) moving = { ...child, children: [] };
          return [child ? { ...i, children: i.children.filter((c) => c.id !== id) } : i];
        }),
      }));
      const item = moving as Item | null;
      return item ? without.map((g) => (g.id === groupId ? { ...g, items: [...g.items, item] } : g)) : gs;
    });
  const newGroup = addingGroup ? (
    <InlineEdit value="" label={t("Name of the new group")} placeholder={t("Name of the new group")} max={150} onSave={addGroup} onClose={() => setAddingGroup(false)} />
  ) : null;

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-3 p-4`}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-xl font-semibold text-[#1f1c17]">{year.title || year.year}</h2>
          <span className="ml-auto text-sm tabular-nums text-[#6f675b]">{t("{done} of {total} done", { done: count.done, total: count.total })}</span>
          <span className="text-2xl font-semibold tabular-nums text-[#1f1c17]">{percent(count)}%</span>
        </div>
        <Bar value={percent(count)} />
        {year.groups.length ? (
          // The groups at a glance: which area is behind, and a tap away.
          <nav className="flex flex-wrap gap-1.5" aria-label={t("Groups")}>
            {year.groups.map((g) => {
              const c = checklistCount([g]);
              const full = c.total > 0 && c.done === c.total;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => document.getElementById(`group-${g.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${full ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-black/10 bg-white text-[#3b352d] hover:bg-[#faf8f2]"}`}
                >
                  {full ? "✓ " : ""}
                  {g.title || t("Goals")}
                  <span className="tabular-nums opacity-70">
                    {c.done}/{c.total}
                  </span>
                </button>
              );
            })}
            <button type="button" onClick={toggleHide} aria-pressed={hideDone} className={`${chip(hideDone)} ml-auto`}>
              {hideDone ? t("Show done") : t("Hide done")}
            </button>
          </nav>
        ) : null}
      </section>

      {year.groups.length === 0 ? (
        <div className={`${card} space-y-3 p-6 text-sm text-[#6f675b]`}>
          <p>{t("This year has no goals yet.")}</p>
          {newGroup ?? (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onPaste} className={btn}>
                {t("Paste from Notes")}
              </button>
              <button type="button" onClick={() => setAddingGroup(true)} className={btn}>
                + {t("New group")}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="mx-auto max-w-3xl space-y-4">
          {year.groups.map((g, index) => (
            <GroupCard
              key={g.id}
              group={g}
              index={index}
              total={year.groups.length}
              groups={year.groups}
              year={year.year}
              hideDone={hideDone}
              carried={carried}
              onEntry={(id, change) => onChange((gs) => mapEntry(gs, id, change))}
              onGroup={(change) => onChange((gs) => gs.map((x) => (x.id === g.id ? change(x) : x)))}
              onMoveTo={moveToGroup}
              onMove={(dir) =>
                onChange((gs) => {
                  const next = [...gs];
                  const [moved] = next.splice(index, 1);
                  next.splice(index + dir, 0, moved);
                  return next;
                })
              }
              onDelete={() => {
                if (g.items.length && !window.confirm(t('Delete the group "{title}" with its {n} goals?', { title: g.title || "—", n: g.items.length }))) return;
                onChange((gs) => gs.filter((x) => x.id !== g.id));
              }}
            />
          ))}
          {newGroup ?? (
            <button type="button" onClick={() => setAddingGroup(true)} className="w-full rounded-2xl border border-dashed border-black/15 p-4 text-sm text-[#8f8676] hover:border-black/30 hover:text-[#1f1c17]">
              + {t("New group")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Moves the entry at `at` one step up or down in a list. */
const step = <T,>(list: T[], at: number, dir: -1 | 1): T[] => {
  if (at < 0 || at + dir < 0 || at + dir >= list.length) return list;
  const next = [...list];
  [next[at], next[at + dir]] = [next[at + dir], next[at]];
  return next;
};

function GroupCard({
  group,
  index,
  total,
  groups,
  year,
  hideDone,
  carried,
  onEntry,
  onGroup,
  onMoveTo,
  onMove,
  onDelete,
}: {
  group: Group;
  index: number;
  total: number;
  groups: Group[];
  year: number;
  hideDone: boolean;
  carried: Map<string, number>;
  onEntry: (id: string, change: (x: SubItem) => SubItem | null) => void;
  onGroup: (change: (g: Group) => Group) => void;
  onMoveTo: (id: string, groupId: string) => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  const t = useT();
  // Which goal's text is a field right now, under which goal a sub-goal is being typed, which goal picks a new group.
  const [renaming, setRenaming] = useState<string | null>(null);
  const [childOf, setChildOf] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [renamingGroup, setRenamingGroup] = useState(false);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [opened, setOpened] = useState(false);
  const count = checklistCount([group]);
  const full = count.total > 0 && count.done === count.total;

  const addChild = (parentId: string, value: string) =>
    onGroup((g) => ({ ...g, items: g.items.map((x) => (x.id === parentId ? { ...x, children: [...x.children, { id: newId(), text: value, done: false }] } : x)) }));
  /** Notes doesn't copy indentation: a goal (and its sub-goals) can go under the one above, and a sub-goal back out. */
  const indent = (i: Item) =>
    onGroup((g) => {
      const at = g.items.findIndex((x) => x.id === i.id);
      if (at < 1) return g;
      const items = [...g.items];
      const prev = items[at - 1];
      items[at - 1] = { ...prev, children: [...prev.children, { id: i.id, text: i.text, done: i.done }, ...i.children] };
      items.splice(at, 1);
      return { ...g, items };
    });
  const outdent = (parent: Item, child: SubItem) =>
    onGroup((g) => {
      const at = g.items.findIndex((x) => x.id === parent.id);
      const k = parent.children.findIndex((c) => c.id === child.id);
      if (at < 0 || k < 0) return g;
      // The sub-goals below it come along, so the order on the screen stays the same.
      const items = [...g.items];
      items.splice(at, 1, { ...parent, children: parent.children.slice(0, k) }, { ...child, children: parent.children.slice(k + 1) });
      return { ...g, items };
    });
  const shift = (id: string, parent: Item | undefined, dir: -1 | 1) =>
    onGroup((g) =>
      parent
        ? { ...g, items: g.items.map((x) => (x.id === parent.id ? { ...x, children: step(x.children, x.children.findIndex((c) => c.id === id), dir) } : x)) }
        : { ...g, items: step(g.items, g.items.findIndex((x) => x.id === id), dir) },
    );

  // A finished group folds into one green line; it opens on a tap. With "Hide done" it stays folded.
  if (full && !opened) {
    return (
      <section id={`group-${group.id}`} className="scroll-mt-20 rounded-2xl border border-emerald-200 bg-emerald-50/70" aria-label={group.title || t("Goals")}>
        <button type="button" onClick={() => setOpened(true)} aria-expanded={false} className="flex w-full items-center gap-2 px-4 py-3 text-left">
          <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-emerald-600 text-[12px] font-bold text-white" aria-hidden>
            ✓
          </span>
          <span className="min-w-0 truncate text-lg font-semibold text-emerald-900">{group.title || t("Goals")}</span>
          <span className="text-xs tabular-nums text-emerald-800">
            {count.done}/{count.total}
          </span>
          <span className="ml-auto text-xs text-emerald-800/70">{t("Show")}</span>
        </button>
      </section>
    );
  }

  const row = (x: SubItem, opts: { item?: Item; index: number; parent?: Item; position: number; siblings: number }) => {
    const kids = opts.item?.children ?? [];
    const kidsDone = kids.filter((c) => c.done).length;
    const years = x.done ? 0 : (carried.get(carriedKey(x.text)) ?? 0);
    const others = groups.filter((g) => g.id !== group.id);
    return (
      <li key={x.id} className={`group flex items-start gap-3 py-1.5 ${opts.parent ? "pl-9" : ""}`}>
        <input id={`p-${x.id}`} type="checkbox" checked={x.done} onChange={(e) => onEntry(x.id, (v) => ({ ...v, done: e.target.checked }))} className="peer sr-only" />
        <label
          htmlFor={`p-${x.id}`}
          aria-hidden
          className={`mt-px flex h-[22px] w-[22px] shrink-0 cursor-pointer items-center justify-center rounded-full border-2 text-[13px] font-bold leading-none transition-colors motion-reduce:transition-none peer-focus-visible:ring-2 peer-focus-visible:ring-[#2b78e4] peer-focus-visible:ring-offset-1 ${
            x.done ? "border-emerald-600 bg-emerald-600 text-white" : "border-black/20 bg-white text-transparent hover:border-black/45"
          }`}
        >
          ✓
        </label>
        {renaming === x.id ? (
          <div className="min-w-0 flex-1">
            <InlineEdit value={x.text} label={t("Rename")} onSave={(v) => onEntry(x.id, (e) => ({ ...e, text: v }))} onClose={() => setRenaming(null)} />
          </div>
        ) : moving === x.id ? (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <span className="min-w-0 truncate text-[15px] text-[#1f1c17]">{x.text}</span>
            <select
              autoFocus
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) onMoveTo(x.id, e.target.value);
                setMoving(null);
              }}
              onBlur={() => setMoving(null)}
              aria-label={t("Move to group")}
              className="h-8 rounded-lg border border-black/10 bg-white px-2 text-base sm:text-sm"
            >
              <option value="">{t("Move to group")}…</option>
              {others.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title || t("Goals")}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <label htmlFor={`p-${x.id}`} className={`min-w-0 flex-1 cursor-pointer text-[15px] leading-snug ${x.done ? "text-[#8f8676] line-through decoration-black/30" : "text-[#1f1c17]"}`}>
            {x.text}
            {kids.length ? (
              // A category shows how much of it is done; green once everything under it is.
              <span className={`ml-2 inline-block rounded-full px-1.5 py-px align-[1px] text-[11px] font-medium tabular-nums no-underline ${kidsDone === kids.length ? "bg-emerald-100 text-emerald-800" : "bg-black/5 text-[#8f8676]"}`}>
                {kidsDone}/{kids.length}
              </span>
            ) : null}
            {years ? (
              // Left open in the years before: one year shows where it came from, more show how long it's been going.
              <span
                className={`ml-2 inline-block rounded-full px-1.5 py-px align-[1px] text-[11px] font-medium ${years > 1 ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-900"}`}
                title={t("Open in the years before too")}
              >
                {years > 1 ? t("year {n}", { n: years + 1 }) : t("from {year}", { year: year - 1 })}
              </span>
            ) : null}
          </label>
        )}
        <Menu
          label={t("Actions")}
          items={[
            { label: t("Rename"), onClick: () => setRenaming(x.id) },
            { label: t("Add a sub-goal"), onClick: () => setChildOf(opts.item!.id), hidden: !opts.item },
            { label: t("Move up"), onClick: () => shift(x.id, opts.parent, -1), hidden: opts.position === 0 },
            { label: t("Move down"), onClick: () => shift(x.id, opts.parent, 1), hidden: opts.position === opts.siblings - 1 },
            { label: t("Move to group"), onClick: () => setMoving(x.id), hidden: !others.length },
            { label: t("Make it a sub-goal of the one above"), onClick: () => indent(opts.item!), hidden: !opts.item || opts.index === 0 },
            { label: t("Make it a goal of its own"), onClick: () => outdent(opts.parent!, x), hidden: !opts.parent },
            { label: t("Delete"), onClick: () => onEntry(x.id, () => null), danger: true },
          ]}
        />
      </li>
    );
  };

  // "Hide done": finished goals go, and so do ticked sub-goals of a category that is still open.
  const visible = group.items.map((i, index) => ({ i, index })).filter(({ i }) => !hideDone || !isFinished(i));
  const hidden = group.items.length - visible.length;

  return (
    <section id={`group-${group.id}`} className={`${card} scroll-mt-20`} aria-label={group.title || t("Goals")}>
      <header className="group flex items-center gap-2 border-b border-black/5 px-4 py-3">
        {renamingGroup ? (
          <div className="min-w-0 flex-1">
            <InlineEdit value={group.title} label={t("Rename")} max={150} allowEmpty onSave={(v) => onGroup((g) => ({ ...g, title: v }))} onClose={() => setRenamingGroup(false)} />
          </div>
        ) : (
          <>
            <h3 className="min-w-0 truncate text-lg font-semibold text-[#1f1c17]">{group.title || t("Goals")}</h3>
            <span className="text-xs tabular-nums text-[#8f8676]">
              {count.done}/{count.total}
            </span>
            <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-black/5 sm:block" aria-hidden>
              <span className="block h-full rounded-full bg-emerald-600" style={{ width: `${percent(count)}%` }} />
            </span>
          </>
        )}
        <span className="ml-auto flex items-center gap-1">
          {full ? (
            <button type="button" onClick={() => setOpened(false)} className="rounded px-1.5 py-0.5 text-xs text-[#8f8676] hover:bg-[#f3efe5] hover:text-[#1f1c17]">
              {t("Fold")}
            </button>
          ) : null}
          <Menu
            label={t("Actions")}
            items={[
              { label: t("Rename"), onClick: () => setRenamingGroup(true) },
              { label: t("Move up"), onClick: () => onMove(-1), hidden: index === 0 },
              { label: t("Move down"), onClick: () => onMove(1), hidden: index === total - 1 },
              { label: t("Delete group"), onClick: onDelete, danger: true },
            ]}
          />
        </span>
      </header>
      <ul className="px-4 py-2">
        {visible.flatMap(({ i, index: at }) => {
          const kids = i.children.map((c, k) => ({ c, k })).filter(({ c }) => !hideDone || !c.done);
          return [
            row(i, { item: i, index: at, position: at, siblings: group.items.length }),
            ...kids.map(({ c, k }) => row(c, { index: at, parent: i, position: k, siblings: i.children.length })),
            childOf === i.id ? (
              <li key={`${i.id}-new`} className="py-1.5 pl-9">
                <InlineEdit value="" label={t("Sub-goal of \"{title}\"", { title: i.text })} placeholder={t("Sub-goal of \"{title}\"", { title: i.text })} onSave={(v) => addChild(i.id, v)} onClose={() => setChildOf(null)} />
              </li>
            ) : null,
          ];
        })}
        {hidden ? <li className="py-1.5 text-xs text-[#8f8676]">{t("Done and hidden: {n}", { n: hidden })}</li> : null}
      </ul>
      <div className="border-t border-black/5 px-4 py-2">
        {adding ? (
          // Stays open after Enter, to type a few goals in a row; Esc or leaving it empty closes it.
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const v = text.trim();
              if (!v) return setAdding(false);
              onGroup((g) => ({ ...g, items: [...g.items, { id: newId(), text: v.slice(0, 500), done: false, children: [] }] }));
              setText("");
            }}
          >
            <input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && (setText(""), setAdding(false))}
              onBlur={() => !text.trim() && setAdding(false)}
              placeholder={t("Add a goal…")}
              aria-label={t("Add a goal…")}
              className={`${field} w-full`}
            />
          </form>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="rounded px-1 py-0.5 text-sm text-[#8f8676] hover:text-[#1f1c17]">
            + {t("Goal")}
          </button>
        )}
      </div>
    </section>
  );
}

// ---- Roadmap ----

function RoadmapView({ year, roadmap, onChange }: { year: number; roadmap: Roadmap; onChange: (change: (r: Roadmap) => Roadmap) => void }) {
  const t = useT();
  const locale = useLocale();
  const [area, setArea] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editingLead, setEditingLead] = useState(false);
  const [editingMonth, setEditingMonth] = useState<number | null>(null);
  const [now] = useState(() => new Date());
  const thisMonth = now.getFullYear() === year ? now.getMonth() : -1;
  const nowRef = useRef<HTMLElement>(null);
  const count = roadmapCount(roadmap);
  const areas = new Map(roadmap.areas.map((a) => [a.key, a]));
  const overdue = roadmap.months.reduce((n, m, mi) => n + (isPast(year, mi, now) ? m.steps.filter((s) => !s.done).length : 0), 0);
  // "New level: … discipline. Never skip twice. …": the first sentence big, the rest small under it.
  const cut = roadmap.finish.indexOf(". ");
  const finishHead = cut > 0 ? roadmap.finish.slice(0, cut) : roadmap.finish;
  const finishRest = cut > 0 ? roadmap.finish.slice(cut + 2) : "";

  useEffect(() => {
    if (thisMonth <= 0 || scrolledTo.has(year)) return;
    scrolledTo.add(year);
    nowRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [thisMonth, year]);

  const editMonth = (mi: number, change: (m: Roadmap["months"][number]) => Roadmap["months"][number]) =>
    onChange((r) => ({ ...r, months: r.months.map((m, i) => (i === mi ? change(m) : m)) }));

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-3 p-4`}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-xl font-semibold text-[#1f1c17]">{t("Roadmap {year}", { year })}</h2>
          <span className="ml-auto text-sm tabular-nums text-[#6f675b]">{t("{done} of {total} steps", { done: count.done, total: count.total })}</span>
          <span className="text-2xl font-semibold tabular-nums text-[#1f1c17]">{percent(count)}%</span>
        </div>
        <Bar value={percent(count)} />
        {editingLead ? (
          <InlineEdit value={roadmap.lead} label={t("What the year is about")} max={1000} multiline allowEmpty onSave={(v) => onChange((r) => ({ ...r, lead: v }))} onClose={() => setEditingLead(false)} />
        ) : roadmap.lead || editing ? (
          <p className="text-sm text-[#6f675b]">
            {roadmap.lead}{" "}
            {editing ? (
              <button type="button" className="text-xs text-[#8f8676] underline hover:text-[#1f1c17]" onClick={() => setEditingLead(true)}>
                {roadmap.lead ? t("Edit") : t("Add a line about the year")}
              </button>
            ) : null}
          </p>
        ) : null}
        {overdue ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{t("{n} steps left in past months: move them on with → or tick them off.", { n: overdue })}</p> : null}
      </section>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("Areas")}>
        {roadmap.areas.map((a) => (
          <button key={a.key} type="button" onClick={() => setArea(area === a.key ? null : a.key)} aria-pressed={area === a.key} className={chip(area === a.key)}>
            <i className="h-2 w-2 rounded-full" style={{ background: safeColor(a.color) }} />
            {a.name}
          </button>
        ))}
        <span className="ml-auto flex flex-wrap gap-1">
          {thisMonth > 0 ? (
            <button type="button" onClick={() => nowRef.current?.scrollIntoView({ block: "start", behavior: "smooth" })} className={chip(false)}>
              {t("To this month")}
            </button>
          ) : null}
          <button type="button" onClick={() => setEditing((e) => !e)} aria-pressed={editing} className={chip(editing)}>
            {editing ? t("Done editing") : `✎ ${t("Edit")}`}
          </button>
        </span>
      </div>

      {/* The road, as on roadmap.sh: a blue spine, a yellow box per month, its steps on dashed brackets to both sides.
          On a phone the spine runs down the left and the steps stack under their month. */}
      <div className="relative pt-2">
        <span className="absolute bottom-0 left-[14px] top-0 w-1 -translate-x-1/2 rounded bg-[#2b78e4] md:left-1/2" aria-hidden />
        {roadmap.months.map((m, mi) => {
          const stage = roadmap.stages.find((s) => s.month === mi);
          const c = stepsCount(m.steps);
          const full = c.total > 0 && c.done === c.total;
          const current = mi === thisMonth;
          const left = c.total - c.done;
          // What's left in a month that's over can move on to the next one (not past December).
          const late = isPast(year, mi, now) && left > 0;
          const canMove = late && mi < 11;
          const next = mi < 11 ? monthName(mi + 1, locale) : "";
          const half = Math.ceil(m.steps.length / 2);
          const side = (steps: Step[], isLeft: boolean) => (
            <div
              className={`flex flex-col gap-2 border-dashed border-[#2b78e4] py-1.5 max-md:ml-14 max-md:border-l-2 max-md:pl-[18px] max-md:pt-2 ${
                isLeft ? "md:col-start-1 md:row-start-1 md:items-end md:border-r-2 md:pr-[22px]" : "md:col-start-3 md:row-start-1 md:items-start md:border-l-2 md:pl-[22px]"
              }`}
            >
              {steps.map((s) => (
                <StepNode
                  key={s.id}
                  step={s}
                  area={areas.get(s.area)}
                  left={isLeft}
                  dim={!!area && s.area !== area}
                  editing={editing}
                  late={late && !s.done}
                  moveTo={canMove && !s.done ? next : null}
                  onMove={() => onChange((r) => moveToNextMonth(r, mi, [s.id]))}
                  onChange={(change) => editMonth(mi, (x) => ({ ...x, steps: x.steps.flatMap((y) => (y.id === s.id ? (change(y) ?? []) : [y])) }))}
                />
              ))}
            </div>
          );
          return (
            <div key={mi}>
              {stage ? (
                <div className="relative mb-7 mt-2 flex pl-[34px] md:justify-center md:pl-0">
                  <span className="relative rounded-full border-2 border-[#2b78e4] bg-white px-4 py-1.5 text-center text-[15px] font-bold text-[#2b78e4]">{stage.title}</span>
                </div>
              ) : null}
              <section
                ref={current ? nowRef : undefined}
                aria-label={monthName(mi, locale)}
                className="relative mb-8 grid scroll-mt-20 grid-cols-[minmax(0,1fr)] items-start md:mb-11 md:grid-cols-[minmax(0,1fr)_220px_minmax(0,1fr)]"
              >
                <div
                  className={`relative z-10 ml-[34px] rounded-xl border-2 border-[#1f1c17] px-3 py-2.5 text-[#1f1c17] shadow-[0_4px_14px_rgba(18,16,13,0.08)] before:absolute before:right-full before:top-[26px] before:w-5 before:border-t-2 before:border-dashed before:border-[#2b78e4] before:content-[''] md:col-start-2 md:row-start-1 md:mx-2.5 md:text-center md:after:absolute md:after:left-full md:after:top-[26px] md:after:w-5 md:after:border-t-2 md:after:border-dashed md:after:border-[#2b78e4] md:after:content-[''] ${
                    full ? "bg-[#57d07f]" : "bg-[#ffe600]"
                  } ${current ? "ring-4 ring-[#2b78e4]" : ""}`}
                >
                  <h3 className="text-[22px] font-bold leading-tight">{monthName(mi, locale)}</h3>
                  {editingMonth === mi ? (
                    <div className="my-1.5">
                      <InlineEdit value={m.title} label={t("What the month is about")} max={60} allowEmpty onSave={(v) => editMonth(mi, (x) => ({ ...x, title: v }))} onClose={() => setEditingMonth(null)} />
                    </div>
                  ) : m.title ? (
                    <p className="mb-1.5 mt-0.5 text-sm">{m.title}</p>
                  ) : null}
                  <span className="inline-flex flex-wrap items-center justify-center gap-1.5">
                    <span className={`rounded-full bg-[#111] px-2.5 py-px text-[13px] font-bold tabular-nums ${full ? "text-[#57d07f]" : "text-[#ffe600]"}`}>
                      {c.done}/{c.total}
                    </span>
                    {current ? <span className="rounded-full bg-[#2b78e4] px-2 py-px text-[12px] font-bold text-white">{t("now")}</span> : null}
                    {late ? <span className="rounded-full bg-rose-600 px-2 py-px text-[12px] font-bold text-white">{t("{n} left", { n: left })}</span> : null}
                    {editing && editingMonth !== mi ? (
                      <button type="button" className="text-xs underline" onClick={() => setEditingMonth(mi)}>
                        {t("Edit")}
                      </button>
                    ) : null}
                  </span>
                  {canMove ? (
                    <button
                      type="button"
                      onClick={() => onChange((r) => moveToNextMonth(r, mi))}
                      className="mt-2 block w-full rounded-lg bg-[#1f1c17] px-2 py-1 text-xs font-medium text-[#ffe600] hover:bg-black"
                    >
                      {t("Move what's left to {month}", { month: next })} →
                    </button>
                  ) : null}
                </div>
                {m.steps.length ? side(m.steps.slice(0, half), true) : null}
                {m.steps.length > half ? side(m.steps.slice(half), false) : null}
                {editing ? (
                  <div className="max-md:ml-14 max-md:pl-[18px] md:col-span-3 md:mx-auto md:w-full md:max-w-xl">
                    <AddStep areas={roadmap.areas} onAdd={(text, a) => editMonth(mi, (x) => ({ ...x, steps: [...x.steps, { id: newId(), text, area: a, done: false }] }))} />
                  </div>
                ) : null}
              </section>
            </div>
          );
        })}
        {roadmap.finish ? (
          <div className="relative flex pl-[34px] md:justify-center md:pl-0">
            <div className="max-w-[420px] rounded-[10px] bg-[#111] px-[22px] py-3.5 text-center text-lg font-bold text-white">
              {finishHead}
              {finishRest ? <small className="mt-1 block text-sm font-normal opacity-80">{finishRest}</small> : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** One step on the road: tap to tick. The dashed line joins it to its bracket (left of it on a phone and on the
 *  right side, right of it on the left side). An overdue step has a red edge and → to move it to the next month;
 *  in edit mode it gets ✎ (renamed in place) and ✕. */
function StepNode({
  step,
  area,
  left,
  dim,
  editing,
  late,
  moveTo,
  onMove,
  onChange,
}: {
  step: Step;
  area: Roadmap["areas"][number] | undefined;
  left: boolean;
  dim: boolean;
  editing: boolean;
  late: boolean;
  moveTo: string | null;
  onMove: () => void;
  onChange: (change: (s: Step) => Step | null) => void;
}) {
  const t = useT();
  const [renaming, setRenaming] = useState(false);
  const line = "before:absolute before:right-full before:top-1/2 before:w-[18px] before:border-t-2 before:border-dashed before:border-[#2b78e4] before:content-[''] md:before:w-5";
  const lineLeft = "md:before:hidden md:after:absolute md:after:left-full md:after:top-1/2 md:after:w-5 md:after:border-t-2 md:after:border-dashed md:after:border-[#2b78e4] md:after:content-['']";
  const tool = "rounded px-1.5 py-1 text-xs hover:bg-black/5";
  return (
    <span
      className={`relative flex max-w-full items-start rounded-lg border shadow-[0_1px_2px_rgba(18,16,13,0.06)] transition-[opacity,background-color,border-color] motion-reduce:transition-none md:max-w-[330px] ${line} ${left ? lineLeft : ""} ${dim ? "opacity-25" : ""} ${
        step.done ? "border-emerald-600/25 bg-emerald-50" : late ? "border-rose-300 bg-white hover:border-[#2b78e4]" : "border-black/10 bg-white hover:border-[#2b78e4]"
      }`}
    >
      {renaming ? (
        <span className="min-w-56 flex-1 p-1.5">
          <InlineEdit value={step.text} label={t("Rename")} max={300} onSave={(v) => onChange((s) => ({ ...s, text: v }))} onClose={() => setRenaming(false)} />
        </span>
      ) : (
        <button
          type="button"
          aria-pressed={step.done}
          title={area?.name}
          onClick={() => onChange((s) => ({ ...s, done: !s.done }))}
          className={`flex min-h-10 min-w-0 flex-1 items-start gap-2 rounded-lg px-3 py-2 text-left text-[15px] leading-snug outline-none focus-visible:ring-2 focus-visible:ring-[#2b78e4] ${
            step.done ? "text-[#8f8676] line-through decoration-black/30" : "text-[#1f1c17]"
          }`}
        >
          <i className="mt-[5px] h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: safeColor(area?.color ?? "") }} />
          <span className="min-w-0">{step.text}</span>
        </button>
      )}
      {!renaming && (moveTo || editing) ? (
        <span className="flex shrink-0 items-center self-center pr-1">
          {moveTo ? (
            <button type="button" className={`${tool} font-semibold text-rose-700`} title={t("Move to {month}", { month: moveTo })} aria-label={t("Move to {month}", { month: moveTo })} onClick={onMove}>
              →
            </button>
          ) : null}
          {editing ? (
            <>
              <button type="button" className={`${tool} text-[#8f8676] hover:text-[#1f1c17]`} title={t("Rename")} aria-label={t("Rename")} onClick={() => setRenaming(true)}>
                ✎
              </button>
              <button type="button" className={`${tool} text-rose-700 hover:bg-rose-50`} title={t("Delete")} aria-label={t("Delete")} onClick={() => onChange(() => null)}>
                ✕
              </button>
            </>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

function AddStep({ areas, onAdd }: { areas: Roadmap["areas"]; onAdd: (text: string, area: string) => void }) {
  const t = useT();
  const [text, setText] = useState("");
  const [area, setArea] = useState(areas[0]?.key ?? "");
  return (
    <form
      className="mt-2 flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onAdd(text.trim().slice(0, 300), area);
        setText("");
      }}
    >
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Add a step…")} aria-label={t("Add a step…")} className={`${field} flex-1 basis-48`} />
      {areas.length ? (
        <select value={area} onChange={(e) => setArea(e.target.value)} aria-label={t("Area")} className={field}>
          {areas.map((a) => (
            <option key={a.key} value={a.key}>
              {a.name}
            </option>
          ))}
        </select>
      ) : null}
    </form>
  );
}

// ---- Dialogs ----

function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={label} className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <h2 className="text-lg font-semibold text-[#1f1c17]">{label}</h2>
        {children}
      </div>
    </div>
  );
}

/** Paste a note copied from the phone: headings become groups, indented lines become sub-goals. */
function PasteDialog({
  years,
  defaultYear,
  onImport,
  onClose,
}: {
  years: Year[];
  defaultYear: number;
  onImport: (year: number, title: string, groups: Group[], replace: boolean) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [text, setText] = useState("");
  const [yearText, setYearText] = useState("");
  const [replace, setReplace] = useState(false);
  const parsed = useMemo(() => (text.trim() ? parseNote(text) : null), [text]);
  const n = Number(yearText || parsed?.year || defaultYear);
  const validYear = Number.isInteger(n) && n >= 1900 && n <= 2200;
  const existing = validYear ? years.find((y) => y.year === n) : undefined;
  const count = parsed ? checklistCount(parsed.groups) : { done: 0, total: 0 };
  const shift = (id: string, indent: boolean) => {
    const line = parsed?.lineOf[id];
    if (line != null) setText((s) => shiftLine(s, line, indent));
  };

  return (
    <Dialog label={t("Paste from Notes")} onClose={onClose}>
      <p className="text-sm text-[#6f675b]">
        {t("Copy the note on the phone and paste it here. A line after an empty line with lines under it is a group; ticked lines (✓) come in done. Notes doesn't copy indentation: press → in the preview to put a line under the one above (\"For home\" → its items).")}
      </p>
      <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={"2027\n\nФінанси\n5,000 € - Фінансова подушка\n[x] 11% бюджету\n\nПокупки\nДля себе\n\tЧаси Seiko"} className={`${field} w-full font-mono !text-sm`} aria-label={t("Note text")} />
      <label className="flex items-center gap-2 text-sm text-[#3b352d]">
        {t("Year")}
        <input inputMode="numeric" value={yearText || String(parsed?.year ?? defaultYear)} onChange={(e) => setYearText(e.target.value.trim())} aria-invalid={!validYear} className={`${field} w-24 ${validYear ? "" : "border-rose-400"}`} />
      </label>
      {parsed ? (
        <div className="max-h-56 overflow-y-auto rounded-xl border border-black/5 bg-[#faf8f2] p-3 text-sm">
          <p className="mb-2 text-xs text-[#8f8676]">
            {t("{groups} groups, {n} goals, {done} done", { groups: parsed.groups.length, n: count.total, done: count.done })}
            {parsed.title ? ` · ${parsed.title}` : ""}
          </p>
          {parsed.groups.map((g) => (
            <div key={g.id} className="mb-2">
              {g.title ? <p className="font-semibold text-[#1f1c17]">{g.title}</p> : null}
              <ul className="text-[#3b352d]">
                {g.items.map((i, index) => (
                  <li key={i.id}>
                    <PreviewLine done={i.done} text={i.text} shift={index > 0 ? { label: "→", title: t("Make it a sub-goal of the one above"), run: () => shift(i.id, true) } : null} />
                    {i.children.map((c) => (
                      <PreviewLine key={c.id} nested done={c.done} text={c.text} shift={{ label: "←", title: t("Make it a goal of its own"), run: () => shift(c.id, false) }} />
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
      {existing?.groups.length ? (
        <label className="flex items-center gap-2 text-sm text-[#3b352d]">
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          {t("Replace the checklist of {year} (otherwise added after it)", { year: n })}
        </label>
      ) : null}
      <div className="flex items-center gap-2 pt-1">
        <button type="button" onClick={onClose} className="ml-auto rounded-full px-3 py-1.5 text-sm text-[#6f675b] hover:bg-[#f3efe5]">
          {t("Cancel")}
        </button>
        <button type="button" disabled={!parsed?.groups.length || !validYear} onClick={() => parsed && onImport(n, parsed.title, parsed.groups, replace)} className={primary}>
          {t("Import")}
        </button>
      </div>
    </Dialog>
  );
}

/** One line of the paste preview, with → or ← to nest it before importing (Notes drops the indentation). */
function PreviewLine({ text, done, nested, shift }: { text: string; done: boolean; nested?: boolean; shift: { label: string; title: string; run: () => void } | null }) {
  return (
    <span className={`group flex items-start gap-1.5 py-0.5 ${nested ? "pl-6" : ""}`}>
      <span className={`mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border text-[9px] leading-none ${done ? "border-emerald-600 bg-emerald-600 text-white" : "border-black/30"}`}>{done ? "✓" : ""}</span>
      <span className="min-w-0 flex-1">{text}</span>
      {shift ? (
        <button type="button" onClick={shift.run} title={shift.title} aria-label={shift.title} className="shrink-0 rounded px-1.5 text-xs text-[#8f8676] hover:bg-black/5 hover:text-[#1f1c17]">
          {shift.label}
        </button>
      ) : null}
    </span>
  );
}

function RoadmapImportDialog({ year, onImport, onClose }: { year: Year; onImport: (r: Roadmap) => void; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const parsed = useMemo(() => {
    if (!text.trim()) return null;
    try {
      return readRoadmap(JSON.parse(text)) ?? ("bad" as const);
    } catch {
      return "bad" as const;
    }
  }, [text]);
  const count = parsed && parsed !== "bad" ? roadmapCount(parsed) : null;

  return (
    <Dialog label={t("Roadmap {year}", { year: year.year })} onClose={onClose}>
      <p className="text-sm text-[#6f675b]">{t("Start an empty roadmap and add steps month by month, or import one as JSON (areas, stages and twelve months).")}</p>
      {year.roadmap ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{t("Importing replaces the current roadmap of this year, ticks included.")}</p> : null}
      <div className="flex gap-2">
        <button type="button" onClick={() => fileRef.current?.click()} className={btn}>
          {t("Choose file")}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) f.text().then(setText);
            e.target.value = "";
          }}
        />
      </div>
      <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder='{"areas": [...], "stages": [...], "months": [...]}' className={`${field} w-full font-mono !text-xs`} aria-label={t("JSON")} />
      {parsed === "bad" ? <p className="text-xs text-rose-700">{t('This isn\'t a roadmap: it needs a "months" array, January first.')}</p> : null}
      {count && parsed && parsed !== "bad" ? (
        <p className="text-xs text-[#6f675b]">{t("{n} steps in {areas} areas, {done} done", { n: count.total, areas: parsed.areas.length, done: count.done })}</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {!year.roadmap ? (
          <button type="button" onClick={() => onImport(emptyRoadmap())} className={btn}>
            {t("Start empty")}
          </button>
        ) : null}
        <button type="button" onClick={onClose} className="ml-auto rounded-full px-3 py-1.5 text-sm text-[#6f675b] hover:bg-[#f3efe5]">
          {t("Cancel")}
        </button>
        <button type="button" disabled={!parsed || parsed === "bad"} onClick={() => parsed && parsed !== "bad" && onImport(parsed)} className={primary}>
          {t("Import")}
        </button>
      </div>
    </Dialog>
  );
}

export default function PlansRoutePage() {
  return (
    <RequireAuth>
      <PlansPage />
    </RequireAuth>
  );
}
