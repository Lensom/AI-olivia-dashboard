"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import {
  checklistCount,
  emptyRoadmap,
  exportRoadmap,
  monthName,
  newId,
  parseNote,
  percent,
  readRoadmap,
  roadmapCount,
  safeColor,
  shiftLine,
  sortYears,
  stepsCount,
  type Group,
  type Item,
  type Plans,
  type Roadmap,
  type SubItem,
  type Year,
} from "@/features/life/plans/types";
import { apiFetch } from "@/lib/api";
import { useLocale, useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";

const card = "overflow-hidden rounded-2xl border border-black/5 bg-white/90 shadow-[0_8px_30px_rgba(18,16,13,0.05)]";
const field = "min-w-0 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-base outline-none focus:border-black/25 sm:text-sm";
const btn = "rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-sm font-medium text-[#3b352d] hover:bg-[#faf8f2]";
const primary = "rounded-full bg-[#1f1c17] px-3.5 py-1.5 text-sm font-medium text-[#f8f4eb] hover:bg-black disabled:opacity-40";
const chip = (on: boolean) =>
  `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${on ? "border-[#1f1c17] bg-[#1f1c17] text-[#f8f4eb]" : "border-black/10 bg-white text-[#3b352d] hover:bg-[#faf8f2]"}`;
/** Row actions: shown on hover with a mouse, always on a phone. */
const iconBtn =
  "rounded px-1.5 py-0.5 text-xs text-[#8f8676] hover:bg-[#f3efe5] hover:text-[#1f1c17] disabled:opacity-30 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 [@media(hover:none)]:opacity-100";
const YEAR_KEY = "olivia.plans.year";
const VIEW_KEY = "olivia.plans.view";

type View = "checklist" | "roadmap";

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
  const [selected, setSelected] = useState<string | null>(() => (typeof window === "undefined" ? null : window.localStorage.getItem(YEAR_KEY)));
  const [view, setView] = useState<View>(() => (typeof window !== "undefined" && window.localStorage.getItem(VIEW_KEY) === "checklist" ? "checklist" : "roadmap"));
  const [pasting, setPasting] = useState(false);
  const [importingRoadmap, setImportingRoadmap] = useState(false);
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

  const select = (id: string) => {
    setSelected(id);
    window.localStorage.setItem(YEAR_KEY, id);
  };
  const pickView = (v: View) => {
    setView(v);
    window.localStorage.setItem(VIEW_KEY, v);
  };
  const editYear = (id: string, change: (y: Year) => Year) => edit((d) => ({ years: d.years.map((y) => (y.id === id ? change(y) : y)) }));

  const addYear = () => {
    const raw = window.prompt(t("Which year?"), String(Math.max(new Date().getFullYear() + 1, ...data.years.map((y) => y.year + 1))))?.trim();
    if (!raw) return;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1900 || n > 2200) return setError("A year is a number like 2027.");
    const existing = data.years.find((y) => y.year === n);
    if (existing) return select(existing.id);
    const id = newId();
    edit((d) => ({ years: [...d.years, { id, year: n, title: "", groups: [], roadmap: null }] }));
    select(id);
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
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setPasting(true)} className={btn}>
              {t("Paste from Notes")}
            </button>
            <button type="button" onClick={addYear} className={primary}>
              + {t("New year")}
            </button>
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800" role="alert">
          {t(error)}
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
            <button type="button" onClick={addYear} className={btn}>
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
              return (
                <button key={y.id} type="button" onClick={() => select(y.id)} aria-pressed={on} className={`${chip(on)} !px-3 !py-1.5 !text-sm`}>
                  {y.year}
                  <span className="tabular-nums opacity-70">{p}%</span>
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
            <span className="ml-auto flex flex-wrap items-center gap-1">
              <button
                type="button"
                className="rounded-full px-2.5 py-1 text-xs text-[#8f8676] hover:bg-[#f3efe5] hover:text-[#1f1c17]"
                onClick={() => {
                  const title = window.prompt(t("Title of the year"), year.title);
                  if (title != null) editYear(year.id, (y) => ({ ...y, title: title.trim().slice(0, 150) }));
                }}
              >
                ✎ {t("Title")}
              </button>
              <button
                type="button"
                className="rounded-full px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-50"
                onClick={() => {
                  if (!window.confirm(t("Delete {year} with its checklist and roadmap?", { year: year.year }))) return;
                  edit((d) => ({ years: d.years.filter((y) => y.id !== year.id) }));
                }}
              >
                {t("Delete year")}
              </button>
            </span>
          </div>

          {shown === "roadmap" && year.roadmap ? (
            <RoadmapView
              key={year.id}
              year={year.year}
              roadmap={year.roadmap}
              onChange={(change) => editYear(year.id, (y) => (y.roadmap ? { ...y, roadmap: change(y.roadmap) } : y))}
              onImport={() => setImportingRoadmap(true)}
              onDelete={() => {
                if (!window.confirm(t("Delete the roadmap of {year}? The checklist stays.", { year: year.year }))) return;
                editYear(year.id, (y) => ({ ...y, roadmap: null }));
              }}
            />
          ) : (
            <ChecklistView key={year.id} year={year} onChange={(change) => editYear(year.id, (y) => ({ ...y, groups: change(y.groups) }))} onPaste={() => setPasting(true)} />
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

function ChecklistView({ year, onChange, onPaste }: { year: Year; onChange: (change: (g: Group[]) => Group[]) => void; onPaste: () => void }) {
  const t = useT();
  const count = checklistCount(year.groups);
  const addGroup = () => {
    const title = window.prompt(t("Name of the new group"))?.trim();
    if (title) onChange((g) => [...g, { id: newId(), title: title.slice(0, 150), items: [] }]);
  };

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-2 p-4`}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-xl font-semibold text-[#1f1c17]">{year.title || year.year}</h2>
          <span className="ml-auto text-sm tabular-nums text-[#6f675b]">{t("{done} of {total} done", { done: count.done, total: count.total })}</span>
          <span className="text-2xl font-semibold tabular-nums text-[#1f1c17]">{percent(count)}%</span>
        </div>
        <Bar value={percent(count)} />
      </section>

      {year.groups.length === 0 ? (
        <div className={`${card} space-y-3 p-6 text-sm text-[#6f675b]`}>
          <p>{t("This year has no goals yet.")}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onPaste} className={btn}>
              {t("Paste from Notes")}
            </button>
            <button type="button" onClick={addGroup} className={btn}>
              + {t("New group")}
            </button>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-3xl space-y-4">
          {year.groups.map((g, index) => (
            <GroupCard
              key={g.id}
              group={g}
              index={index}
              total={year.groups.length}
              onEntry={(id, change) => onChange((gs) => mapEntry(gs, id, change))}
              onGroup={(change) => onChange((gs) => gs.map((x) => (x.id === g.id ? change(x) : x)))}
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
          <button type="button" onClick={addGroup} className="w-full rounded-2xl border border-dashed border-black/15 p-4 text-sm text-[#8f8676] hover:border-black/30 hover:text-[#1f1c17]">
            + {t("New group")}
          </button>
        </div>
      )}
    </div>
  );
}

function GroupCard({
  group,
  index,
  total,
  onEntry,
  onGroup,
  onMove,
  onDelete,
}: {
  group: Group;
  index: number;
  total: number;
  onEntry: (id: string, change: (x: SubItem) => SubItem | null) => void;
  onGroup: (change: (g: Group) => Group) => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  const t = useT();
  const [adding, setAdding] = useState("");
  const count = checklistCount([group]);
  const rename = (x: SubItem) => {
    const text = window.prompt(t("Rename"), x.text)?.trim();
    if (text) onEntry(x.id, (e) => ({ ...e, text: text.slice(0, 500) }));
  };
  const addChild = (i: Item) => {
    const text = window.prompt(t("Sub-goal of \"{title}\"", { title: i.text }))?.trim();
    if (text) onGroup((g) => ({ ...g, items: g.items.map((x) => (x.id === i.id ? { ...x, children: [...x.children, { id: newId(), text: text.slice(0, 500), done: false }] } : x)) }));
  };
  /** Notes doesn't copy indentation: → puts a goal (and its sub-goals) under the one above, ← takes a sub-goal out. */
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
  const row = (x: SubItem, opts: { item?: Item; index: number; parent?: Item }) => (
    <li key={x.id} className={`group flex items-start gap-3 rounded-lg py-1.5 ${opts.parent ? "pl-9" : ""}`}>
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
      <label htmlFor={`p-${x.id}`} className={`min-w-0 flex-1 cursor-pointer text-[15px] leading-snug ${x.done ? "text-[#8f8676] line-through decoration-black/30" : "text-[#1f1c17]"}`}>
        {x.text}
      </label>
      <span className="flex shrink-0 items-center">
        {opts.item && opts.index > 0 ? (
          <button type="button" className={iconBtn} onClick={() => indent(opts.item!)} title={t("Make it a sub-goal of the one above")} aria-label={t("Make it a sub-goal of the one above")}>
            →
          </button>
        ) : null}
        {opts.parent ? (
          <button type="button" className={iconBtn} onClick={() => outdent(opts.parent!, x)} title={t("Make it a goal of its own")} aria-label={t("Make it a goal of its own")}>
            ←
          </button>
        ) : null}
        {opts.item ? (
          <button type="button" className={iconBtn} onClick={() => addChild(opts.item!)} title={t("Add a sub-goal")} aria-label={t("Add a sub-goal")}>
            +
          </button>
        ) : null}
        <button type="button" className={iconBtn} onClick={() => rename(x)} title={t("Rename")} aria-label={t("Rename")}>
          ✎
        </button>
        <button type="button" className={iconBtn} onClick={() => onEntry(x.id, () => null)} title={t("Delete")} aria-label={t("Delete")}>
          ✕
        </button>
      </span>
    </li>
  );

  return (
    <section className={card} aria-label={group.title || t("Goals")}>
      <header className="group flex items-center gap-2 border-b border-black/5 px-4 py-3">
        <h3 className="min-w-0 truncate text-lg font-semibold text-[#1f1c17]">{group.title || t("Goals")}</h3>
        <span className="text-xs tabular-nums text-[#8f8676]">
          {count.done}/{count.total}
        </span>
        <span className="ml-auto flex items-center gap-0.5">
          <button
            type="button"
            className={iconBtn}
            title={t("Rename")}
            aria-label={t("Rename")}
            onClick={() => {
              const title = window.prompt(t("Rename"), group.title);
              if (title != null) onGroup((g) => ({ ...g, title: title.trim().slice(0, 150) }));
            }}
          >
            ✎
          </button>
          <button type="button" className={iconBtn} disabled={index === 0} onClick={() => onMove(-1)} title={t("Move up")} aria-label={t("Move up")}>
            ↑
          </button>
          <button type="button" className={iconBtn} disabled={index === total - 1} onClick={() => onMove(1)} title={t("Move down")} aria-label={t("Move down")}>
            ↓
          </button>
          <button type="button" className={iconBtn} onClick={onDelete} title={t("Delete group")} aria-label={t("Delete group")}>
            ✕
          </button>
        </span>
      </header>
      <ul className="px-4 py-2">{group.items.flatMap((i, index) => [row(i, { item: i, index }), ...i.children.map((c) => row(c, { index, parent: i }))])}</ul>
      <form
        className="border-t border-black/5 px-4 py-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          const text = adding.trim();
          if (!text) return;
          onGroup((g) => ({ ...g, items: [...g.items, { id: newId(), text: text.slice(0, 500), done: false, children: [] }] }));
          setAdding("");
        }}
      >
        <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder={t("Add a goal…")} aria-label={t("Add a goal…")} className={`${field} w-full`} />
      </form>
    </section>
  );
}

// ---- Roadmap ----

function RoadmapView({
  year,
  roadmap,
  onChange,
  onImport,
  onDelete,
}: {
  year: number;
  roadmap: Roadmap;
  onChange: (change: (r: Roadmap) => Roadmap) => void;
  onImport: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const [area, setArea] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const now = new Date();
  const thisMonth = now.getFullYear() === year ? now.getMonth() : -1;
  const nowRef = useRef<HTMLElement>(null);
  const count = roadmapCount(roadmap);
  const areas = new Map(roadmap.areas.map((a) => [a.key, a]));
  // "New level: … discipline. Never skip twice. …": the first sentence big, the rest small under it.
  const cut = roadmap.finish.indexOf(". ");
  const finishHead = cut > 0 ? roadmap.finish.slice(0, cut) : roadmap.finish;
  const finishRest = cut > 0 ? roadmap.finish.slice(cut + 2) : "";

  // Opening this year's roadmap starts at the current month, as the old page did.
  useEffect(() => {
    if (thisMonth > 0) nowRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [thisMonth]);

  const editMonth = (mi: number, change: (m: Roadmap["months"][number]) => Roadmap["months"][number]) =>
    onChange((r) => ({ ...r, months: r.months.map((m, i) => (i === mi ? change(m) : m)) }));

  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(exportRoadmap(roadmap), null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `roadmap-${year}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-3 p-4`}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-xl font-semibold text-[#1f1c17]">{t("Roadmap {year}", { year })}</h2>
          <span className="ml-auto text-sm tabular-nums text-[#6f675b]">{t("{done} of {total} steps", { done: count.done, total: count.total })}</span>
          <span className="text-2xl font-semibold tabular-nums text-[#1f1c17]">{percent(count)}%</span>
        </div>
        <Bar value={percent(count)} />
        {roadmap.lead || editing ? (
          <p className="group text-sm text-[#6f675b]">
            {roadmap.lead}{" "}
            {editing ? (
              <button
                type="button"
                className="text-xs text-[#8f8676] underline hover:text-[#1f1c17]"
                onClick={() => {
                  const lead = window.prompt(t("What the year is about"), roadmap.lead);
                  if (lead != null) onChange((r) => ({ ...r, lead: lead.trim().slice(0, 1000) }));
                }}
              >
                {roadmap.lead ? t("Edit") : t("Add a line about the year")}
              </button>
            ) : null}
          </p>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("Areas")}>
        {roadmap.areas.map((a) => (
          <button key={a.key} type="button" onClick={() => setArea(area === a.key ? null : a.key)} aria-pressed={area === a.key} className={chip(area === a.key)}>
            <i className="h-2 w-2 rounded-full" style={{ background: safeColor(a.color) }} />
            {a.name}
          </button>
        ))}
        <span className="ml-auto flex flex-wrap gap-1">
          <button type="button" onClick={() => setEditing((e) => !e)} aria-pressed={editing} className={chip(editing)}>
            {editing ? t("Done editing") : `✎ ${t("Edit")}`}
          </button>
          {editing ? (
            <>
              <button type="button" onClick={download} className={chip(false)}>
                {t("Export JSON")}
              </button>
              <button type="button" onClick={onImport} className={chip(false)}>
                {t("Import JSON")}
              </button>
              <button type="button" onClick={onDelete} className="rounded-full px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-50">
                {t("Delete roadmap")}
              </button>
            </>
          ) : null}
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
          const half = Math.ceil(m.steps.length / 2);
          const side = (steps: Roadmap["months"][number]["steps"], left: boolean) => (
            <div
              className={`flex flex-col gap-2 border-dashed border-[#2b78e4] py-1.5 max-md:ml-14 max-md:border-l-2 max-md:pl-[18px] max-md:pt-2 ${
                left ? "md:col-start-1 md:row-start-1 md:items-end md:border-r-2 md:pr-[22px]" : "md:col-start-3 md:row-start-1 md:items-start md:border-l-2 md:pl-[22px]"
              }`}
            >
              {steps.map((s) => (
                <StepNode
                  key={s.id}
                  step={s}
                  area={areas.get(s.area)}
                  left={left}
                  dim={!!area && s.area !== area}
                  editing={editing}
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
                  {m.title ? <p className="mb-1.5 mt-0.5 text-sm">{m.title}</p> : null}
                  <span className="inline-flex flex-wrap items-center justify-center gap-1.5">
                    <span className={`rounded-full bg-[#111] px-2.5 py-px text-[13px] font-bold tabular-nums ${full ? "text-[#57d07f]" : "text-[#ffe600]"}`}>
                      {c.done}/{c.total}
                    </span>
                    {current ? <span className="rounded-full bg-[#2b78e4] px-2 py-px text-[12px] font-bold text-white">{t("now")}</span> : null}
                    {editing ? (
                      <button
                        type="button"
                        className="text-xs underline"
                        onClick={() => {
                          const title = window.prompt(t("What the month is about"), m.title);
                          if (title != null) editMonth(mi, (x) => ({ ...x, title: title.trim().slice(0, 60) }));
                        }}
                      >
                        {t("Edit")}
                      </button>
                    ) : null}
                  </span>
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
 *  right side, right of it on the left side). In edit mode it gets ✎ and ✕. */
function StepNode({
  step,
  area,
  left,
  dim,
  editing,
  onChange,
}: {
  step: Roadmap["months"][number]["steps"][number];
  area: Roadmap["areas"][number] | undefined;
  left: boolean;
  dim: boolean;
  editing: boolean;
  onChange: (change: (s: Roadmap["months"][number]["steps"][number]) => Roadmap["months"][number]["steps"][number] | null) => void;
}) {
  const t = useT();
  const line = "before:absolute before:right-full before:top-1/2 before:w-[18px] before:border-t-2 before:border-dashed before:border-[#2b78e4] before:content-[''] md:before:w-5";
  const lineLeft = "md:before:hidden md:after:absolute md:after:left-full md:after:top-1/2 md:after:w-5 md:after:border-t-2 md:after:border-dashed md:after:border-[#2b78e4] md:after:content-['']";
  return (
    <span
      className={`relative flex max-w-full items-start rounded-lg border shadow-[0_1px_2px_rgba(18,16,13,0.06)] transition-[opacity,background-color,border-color] motion-reduce:transition-none md:max-w-[330px] ${line} ${left ? lineLeft : ""} ${dim ? "opacity-25" : ""} ${
        step.done ? "border-emerald-600/25 bg-emerald-50" : "border-black/10 bg-white hover:border-[#2b78e4]"
      }`}
    >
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
      {editing ? (
        <span className="flex shrink-0 items-center self-center pr-1">
          <button
            type="button"
            className="rounded px-1.5 py-1 text-xs text-[#8f8676] hover:bg-black/5 hover:text-[#1f1c17]"
            title={t("Rename")}
            aria-label={t("Rename")}
            onClick={() => {
              const text = window.prompt(t("Rename"), step.text)?.trim();
              if (text) onChange((s) => ({ ...s, text: text.slice(0, 300) }));
            }}
          >
            ✎
          </button>
          <button type="button" className="rounded px-1.5 py-1 text-xs text-rose-700 hover:bg-rose-50" title={t("Delete")} aria-label={t("Delete")} onClick={() => onChange(() => null)}>
            ✕
          </button>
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
