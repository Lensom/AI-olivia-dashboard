"use client";

import { ChevronIcon, inlineIcon, PencilIcon, StarIcon } from "@/components/layout/icons";
import { Suspense, useMemo, useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import {
  SORTS,
  countOf,
  itemsOf,
  STATUSES,
  emptyItem,
  nextStatus,
  type Group,
  type Improvements,
  type Item,
  type Sort,
  type StatusFilter,
} from "@/features/life/improvements/types";
import { newId, norm } from "@/features/life/places/types";
import { useSavedDoc } from "@/lib/use-saved-doc";
import { ActiveFilters, listSearch, listSortSelect } from "@/features/shared/list-page";
import { useStoredState, useUrlFilters } from "@/features/shared/url-filters";
import { useLocale, useT } from "@/lib/i18n";
import { AddInline, ItemRow, RenameField, StackedBar, StatusButton, card, chip, list, smallBtn, splitEmoji, type Editing, type Row } from "@/features/life/improvements/ui";
import { Editor, ImportDialog } from "@/features/life/improvements/editors";
import { ImprovementsSkeleton } from "@/components/skeletons/life";

type ImprovementFilters = { q: string; status: StatusFilter; area: string };
const NO_IMPROVEMENT_FILTERS: ImprovementFilters = { q: "", status: "all", area: "all" };
const IMPROVEMENT_URL_KEYS = { q: "q", status: "status", area: "area" };



const COLLAPSED_KEY = "olivia.improvements.collapsed.v1";
const RECENT_DAYS = 30;

function readCollapsed(): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(COLLAPSED_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeCollapsed(ids: string[]) {
  try {
    window.localStorage.setItem(COLLAPSED_KEY, JSON.stringify(ids));
  } catch {
    // Not remembered; folding still works.
  }
}

function ImprovementsPage() {
  const t = useT();
  const locale = useLocale();
  const { doc: data, loaded, error, edit, editWithUndo } = useSavedDoc<Improvements>("/life/improvements", { sections: [] }, {
    read: (d) => ({ sections: d.sections }),
    loadError: "Could not load your list. Is the backend running?",
  });
  // Remembered between visits and kept in the address (url-filters.ts).
  const [filters, setFilters] = useUrlFilters("olivia.improvements.filters", NO_IMPROVEMENT_FILTERS, IMPROVEMENT_URL_KEYS);
  const { q: query, status, area: section } = filters;
  const setSection = (area: string) => setFilters({ area });
  const [sortState, setSortState] = useStoredState<{ sort: Sort }>("olivia.improvements.sort", { sort: "sections" });
  const sort = sortState.sort;
  const [editing, setEditing] = useState<Editing | null>(null);
  const [importing, setImporting] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
  // The area or group whose title is being changed.
  const [renaming, setRenaming] = useState<string | null>(null);
  // Read lazily: this page renders only after login, in the browser.
  const [collapsed, setCollapsed] = useState<string[]>(() => (typeof window === "undefined" ? [] : readCollapsed()));

  const fold = (next: string[]) => {
    setCollapsed(next);
    writeCollapsed(next);
  };

  const mapItem = (id: string, change: (i: Item) => Item) =>
    edit((d) => ({ sections: d.sections.map((s) => ({ ...s, groups: s.groups.map((g) => ({ ...g, items: g.items.map((i) => (i.id === id ? change(i) : i)) })) })) }));

  const rows: Row[] = useMemo(() => data.sections.flatMap((s) => s.groups.flatMap((g) => g.items.map((item) => ({ item, group: g, section: s })))), [data]);
  const all = countOf(rows.map((r) => r.item));
  const percent = all.total ? Math.round((all.done / all.total) * 100) : 0;
  const focus = rows.filter((r) => r.item.focus);
  const [nowMs] = useState(() => Date.now());
  const recent = rows
    .filter((r) => r.item.status === "done" && r.item.changed_at && nowMs - Date.parse(r.item.changed_at) < RECENT_DAYS * 86400000)
    .sort((a, b) => Date.parse(b.item.changed_at) - Date.parse(a.item.changed_at));
  // The area furthest behind, counting in progress as half done.
  const weakest = useMemo(() => {
    const scored = data.sections
      .map((s) => {
        const c = countOf(itemsOf(s));
        return { section: s, score: c.total ? (c.done + c.progress / 2) / c.total : 1, c };
      })
      .filter((x) => x.c.total >= 2);
    return scored.sort((a, b) => a.score - b.score)[0] ?? null;
  }, [data]);

  const shown = useMemo(() => {
    const q = norm(query.trim());
    const kept = rows.filter(
      ({ item, group, section: s }) =>
        (status === "all" || item.status === status) &&
        (section === "all" || s.id === section) &&
        (!q || norm(`${item.name} ${item.details} ${item.note} ${group.title} ${s.title}`).includes(q)),
    );
    if (sort === "name") return [...kept].sort((a, b) => a.item.name.localeCompare(b.item.name, locale));
    if (sort !== "sections") return [...kept].sort((a, b) => Number(b.item.status === sort) - Number(a.item.status === sort));
    return kept;
  }, [rows, status, section, query, sort, locale]);
  const filtering = status !== "all" || section !== "all" || query.trim() !== "";

  function cycle(id: string) {
    mapItem(id, (i) => ({ ...i, status: nextStatus(i.status), changed_at: new Date().toISOString() }));
  }

  function save(e: Editing) {
    const before = rows.find((r) => r.item.id === e.item.id)?.item;
    const item = { ...e.item, changed_at: before && before.status === e.item.status ? e.item.changed_at : new Date().toISOString() };
    edit((d) => {
      const without = d.sections.map((s) => ({ ...s, groups: s.groups.map((g) => ({ ...g, items: g.items.filter((i) => i.id !== item.id) })) }));
      return {
        sections: without.map((s) => ({
          ...s,
          groups: s.groups.map((g) => {
            if (g.id !== e.groupId) return g;
            // An edited item keeps its place in its group; a new or moved one goes last.
            const old = d.sections.flatMap((x) => x.groups).find((x) => x.id === g.id)?.items.findIndex((i) => i.id === item.id) ?? -1;
            const items = [...g.items];
            items.splice(old >= 0 ? old : items.length, 0, item);
            return { ...g, items };
          }),
        })),
      };
    });
    setEditing(null);
  }

  function remove(id: string) {
    const title = rows.find((r) => r.item.id === id)?.item.name ?? "";
    void editWithUndo(
      (d) => ({ sections: d.sections.map((s) => ({ ...s, groups: s.groups.map((g) => ({ ...g, items: g.items.filter((i) => i.id !== id) })) })) }),
      t("Deleted “{title}”", { title }),
    );
    setEditing(null);
  }

  const addSection = (title: string) => edit((d) => ({ sections: [...d.sections, { id: newId(), title, groups: [] }] }));
  const addGroup = (sectionId: string, title: string) => {
    const group: Group = { id: newId(), ...splitEmoji(title), items: [] };
    edit((d) => ({ sections: d.sections.map((s) => (s.id === sectionId ? { ...s, groups: [...s.groups, group] } : s)) }));
  };
  const renameSection = (id: string, title: string) => {
    edit((d) => ({ sections: d.sections.map((s) => (s.id === id ? { ...s, title } : s)) }));
    setRenaming(null);
  };
  const renameGroup = (id: string, text: string) => {
    edit((d) => ({ sections: d.sections.map((s) => ({ ...s, groups: s.groups.map((g) => (g.id === id ? { ...g, ...splitEmoji(text) } : g)) })) }));
    setRenaming(null);
  };
  const deleteSection = (id: string) => {
    const title = data.sections.find((s) => s.id === id)?.title ?? "";
    void editWithUndo((d) => ({ sections: d.sections.filter((s) => s.id !== id) }), t("Deleted “{title}”", { title }));
    setRenaming(null);
  };
  const deleteGroup = (id: string) => {
    const title = data.sections.flatMap((s) => s.groups).find((g) => g.id === id)?.title ?? "";
    void editWithUndo((d) => ({ sections: d.sections.map((s) => ({ ...s, groups: s.groups.filter((g) => g.id !== id) })) }), t("Deleted “{title}”", { title }));
    setRenaming(null);
  };
  const newItem = (sectionId: string, groupId: string) => setEditing({ item: emptyItem(), sectionId, groupId, isNew: true });

  /** Something to take on next: a not-started item among those shown, brought into view. */
  function whatNext() {
    const pool = shown.filter((r) => r.item.status === "todo");
    if (!pool.length) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (collapsed.includes(pick.section.id)) fold(collapsed.filter((id) => id !== pick.section.id));
    setHighlight(pick.item.id);
    requestAnimationFrame(() => document.getElementById(`item-${pick.item.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }

  const itemRow = (r: Row) => (
    <ItemRow
      key={r.item.id}
      row={r}
      showGroup={sort !== "sections"}
      highlighted={highlight === r.item.id}
      onStatus={() => cycle(r.item.id)}
      onFocus={() => mapItem(r.item.id, (i) => ({ ...i, focus: !i.focus }))}
      onEdit={() => setEditing({ item: r.item, sectionId: r.section.id, groupId: r.group.id, isNew: false })}
    />
  );
  const allFolded = data.sections.every((s) => collapsed.includes(s.id));

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        {/* basis-64: on a phone the buttons move below instead of squeezing the title into a narrow column. */}
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="text-3xl font-semibold text-ink">{t("Improvements")}</h1>
          <p className="mt-1 text-sm text-muted">
            {loaded && rows.length
              ? [
                  focus.length ? t("{n} in focus", { n: focus.length }) : null,
                  t("{n} in progress", { n: rows.filter((r) => r.item.status === "in_progress").length }),
                  t("{done} of {total} done", { done: rows.filter((r) => r.item.status === "done").length, total: rows.length }),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : t("Habits and goals across every area of life: what's done, what's in progress, what's next.")}
          </p>
        </div>
        {loaded ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setImporting(true)} className="rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-sm font-medium text-ink-2 hover:bg-surface">
              {t("Import JSON")}
            </button>
            {rows.length ? (
              <button type="button" onClick={whatNext} className="rounded-full bg-ink px-3.5 py-1.5 text-sm font-medium text-paper hover:bg-black">
                {t("What to take on next?")}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800" role="alert">
          {t(error)}
        </p>
      ) : null}

      {!loaded ? (
        <ImprovementsSkeleton />
      ) : !data.sections.length ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-black/10 bg-white/70 px-6 py-10 text-center">
          <p className="text-sm text-muted">{t("Start with an area of life, such as Health or Home — or import your list from JSON.")}</p>
          <div className="mx-auto max-w-sm">
            <AddInline placeholder={t("New area, e.g. Health")} onAdd={addSection} />
          </div>
        </div>
      ) : (
        <>
          {/* One strip instead of three cards: the totals, the area furthest behind, and what got done lately.
              Each column is laid out alike (label, value, detail) with the same space on both sides of a divider. */}
          <section className={`${card} grid gap-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] sm:gap-0 sm:divide-x sm:divide-black/5`} aria-label={t("Achieved")}>
            <div className="min-w-0 sm:pr-5">
              <p className="text-xs font-medium text-subtle">{t("Achieved")}</p>
              <p className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tabular-nums text-ink">
                  {all.done}
                  <span className="text-sm font-normal text-subtle"> / {all.total}</span>
                </span>
                <span className="text-sm font-semibold tabular-nums text-emerald-700">{percent}%</span>
              </p>
              <div className="mt-2" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={t("Achieved")}>
                <StackedBar done={all.done} progress={all.progress} total={all.total} />
              </div>
              <p className="mt-1.5 flex gap-3 text-[11px] text-subtle">
                <span>
                  <span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-400" aria-hidden />
                  {t("Underway")} {all.progress}
                </span>
                <span>
                  <span className="mr-1 inline-block h-2 w-2 rounded-full bg-line-strong" aria-hidden />
                  {t("Not yet started")} {all.total - all.done - all.progress}
                </span>
              </p>
            </div>
            <button
              type="button"
              disabled={!weakest}
              onClick={() => weakest && setSection(weakest.section.id)}
              className="flex min-w-0 flex-col items-start justify-start rounded-xl text-left max-sm:border-t max-sm:border-black/5 max-sm:pt-4 sm:px-5 enabled:hover:bg-black/[0.02]"
              title={weakest ? weakest.section.title : undefined}
            >
              <span className="text-xs font-medium text-subtle">{t("Needs the most attention")}</span>
              <span className="mt-1 block max-w-full truncate text-2xl font-semibold leading-tight text-ink">{weakest ? weakest.section.title : "—"}</span>
              {weakest ? <span className="mt-2 text-xs text-subtle">{t("{done} of {n} done, {p} in progress", { done: weakest.c.done, n: weakest.c.total, p: weakest.c.progress })}</span> : null}
            </button>
            <div className="min-w-0 max-sm:border-t max-sm:border-black/5 max-sm:pt-4 sm:pl-5">
              <p className="text-xs font-medium text-subtle">{t("Done in the last 30 days")}</p>
              <p className="mt-1 text-2xl font-semibold leading-tight tabular-nums text-ink">{recent.length}</p>
              <p className="mt-2 line-clamp-2 text-xs text-subtle" title={recent.map((r) => r.item.name).join(", ")}>
                {recent.length ? recent.map((r) => r.item.name).join(", ") : t("Mark something done — it shows here.")}
              </p>
            </div>
          </section>

          <section aria-label={t("Focus now")} className="space-y-2">
            <h2 className="text-sm font-semibold text-ink"><StarIcon className={`${inlineIcon} mr-1.5 text-amber-500`} />{t("Focus now")}</h2>
            {focus.length ? (
              <div className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
                {focus.map((r) => (
                  <div key={r.item.id} className="flex w-64 shrink-0 snap-start items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3 sm:w-auto sm:max-w-xs">
                    <StatusButton status={r.item.status} name={r.item.name} onClick={() => cycle(r.item.id)} />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold leading-snug text-ink">{r.item.name}</p>
                      <p className="truncate text-[11px] text-subtle">
                        {r.group.emoji} {r.section.title}
                      </p>
                    </div>
                    <button type="button" onClick={() => mapItem(r.item.id, (i) => ({ ...i, focus: false }))} className={smallBtn} aria-label={t("Remove from focus: {name}", { name: r.item.name })}>
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-black/10 bg-white/60 px-4 py-3 text-xs text-subtle">{t("Star ☆ two or three things you're working on now: they'll stay here, on top.")}</p>
            )}
          </section>

          <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-6">
            {/* Wide screens: the areas as a menu on the side, each with its progress. Phones get the chips below. */}
            <nav className="sticky top-4 hidden space-y-0.5 lg:block" aria-label={t("Area")}>
              {[{ id: "all", title: t("All"), c: all }, ...data.sections.map((s) => ({ id: s.id, title: s.title, c: countOf(itemsOf(s)) }))].map((s) => {
                const on = section === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSection(on && s.id !== "all" ? "all" : s.id)}
                    aria-pressed={on}
                    className={`block w-full rounded-xl px-3 py-2 text-left ${on ? "bg-ink text-paper" : "text-ink-2 hover:bg-black/[0.03]"}`}
                  >
                    <span className="flex items-baseline gap-2 text-sm">
                      <span className="min-w-0 flex-1 truncate font-medium">{s.title}</span>
                      <span className={`shrink-0 text-xs tabular-nums ${on ? "text-paper/70" : "text-subtle"}`}>
                        {s.c.done}/{s.c.total}
                      </span>
                    </span>
                    <StackedBar done={s.c.done} progress={s.c.progress} total={s.c.total} className="mt-1.5 h-1" />
                  </button>
                );
              })}
            </nav>

            <div className="min-w-0 space-y-4">
              <section className="space-y-2.5" aria-label={t("Filters")}>
                <div className="flex flex-wrap items-center gap-2">
                  <input value={query} onChange={(e) => setFilters({ q: e.target.value })} placeholder={t("Search habits and goals…")} aria-label={t("Search habits and goals…")} className={listSearch} />
                  {/* Phones: the status pills scroll sideways on a row of their own; wider screens keep one row. */}
                  <div className="scroll-row flex grow basis-full sm:contents">
                    <span className="inline-flex h-8 items-center rounded-full border border-black/10 bg-white p-0.5" role="group" aria-label={t("Status")}>
                      {([["all", t("All"), all.total, ""] as const, ...STATUSES.map((s) => [s.value, t(s.label), rows.filter((r) => r.item.status === s.value).length, s.dot] as const)]).map(([value, label, n, dot]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setFilters({ status: value })}
                          aria-pressed={status === value}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${status === value ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
                        >
                          {dot ? <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden /> : null}
                          {label} <span className="tabular-nums opacity-70">{n}</span>
                        </button>
                      ))}
                    </span>
                  </div>
                  <select value={sort} onChange={(e) => setSortState({ sort: e.target.value as Sort })} aria-label={t("Sort")} className={`${listSortSelect} sm:ml-auto`}>
                    {SORTS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {t(s.label)}
                      </option>
                    ))}
                  </select>
                </div>
                {filtering ? <ActiveFilters filters={[]} shown={shown.length} onClearAll={() => setFilters(NO_IMPROVEMENT_FILTERS)} /> : null}
                <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 lg:hidden" role="group" aria-label={t("Area")}>
                  <button type="button" onClick={() => setSection("all")} aria-pressed={section === "all"} className={chip(section === "all")}>
                    {t("All")}
                  </button>
                  {data.sections.map((s) => {
                    const c = countOf(itemsOf(s));
                    return (
                      <button key={s.id} type="button" onClick={() => setSection(section === s.id ? "all" : s.id)} aria-pressed={section === s.id} className={chip(section === s.id)}>
                        {s.title}
                        <span className="tabular-nums opacity-70">
                          {c.done}/{c.total}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {sort !== "sections" ? (
                shown.length ? (
                  <ul className={`${list} divide-y divide-black/5`}>{shown.map(itemRow)}</ul>
                ) : (
                  <p className="text-sm text-subtle">{t("Nothing matches these filters.")}</p>
                )
              ) : (
                <div className="space-y-4">
                  {filtering && !shown.length ? <p className="text-sm text-subtle">{t("Nothing matches these filters.")}</p> : null}
                  <div className="flex justify-end">
                    <button type="button" onClick={() => fold(allFolded ? [] : data.sections.map((s) => s.id))} className={smallBtn}>
                      {allFolded ? t("Expand all") : t("Collapse all")}
                    </button>
                  </div>
                  {data.sections.map((s) => {
                    const visible = shown.filter((r) => r.section.id === s.id);
                    if (filtering && !visible.length) return null;
                    const c = countOf(itemsOf(s));
                    // Picking one area opens it, even if it was folded.
                    const open = section === s.id || !collapsed.includes(s.id);
                    return (
                      <section key={s.id} className={list} aria-label={s.title}>
                        {renaming === s.id ? (
                          <div className="px-4 py-3">
                            <RenameField
                              value={s.title}
                              label={t("Area name")}
                              onSave={(v) => renameSection(s.id, v)}
                              onCancel={() => setRenaming(null)}
                              onDelete={s.groups.some((g) => g.items.length) ? undefined : () => deleteSection(s.id)}
                            />
                          </div>
                        ) : (
                          <h2 className="group/title flex items-center gap-1 pr-2">
                            <button
                              type="button"
                              onClick={() => fold(open ? [...collapsed, s.id] : collapsed.filter((id) => id !== s.id))}
                              aria-expanded={open}
                              className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left"
                            >
                              <span className={`text-[10px] text-subtle transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`} aria-hidden>
                                <ChevronIcon className="h-3 w-3" />
                              </span>
                              <span className="min-w-0 truncate text-lg font-semibold text-ink">{s.title}</span>
                              <span className="shrink-0 text-xs tabular-nums text-subtle">
                                {c.done}/{c.total}
                              </span>
                              <StackedBar done={c.done} progress={c.progress} total={c.total} className="ml-auto hidden h-1.5 w-32 shrink-0 sm:flex" />
                            </button>
                            <button type="button" onClick={() => setRenaming(s.id)} aria-label={t("Rename: {name}", { name: s.title })} title={t("Rename")} className={`${smallBtn} shrink-0`}>
                              <PencilIcon className="h-3.5 w-3.5" />
                            </button>
                          </h2>
                        )}
                        {open ? (
                          <div className="border-t border-black/5">
                            {s.groups.map((g) => {
                              const items = visible.filter((r) => r.group.id === g.id);
                              if (filtering && !items.length) return null;
                              return (
                                <div key={g.id} className="border-b border-black/5 last:border-b-0">
                                  {renaming === g.id ? (
                                    <div className="bg-surface px-4 py-2">
                                      <RenameField
                                        value={`${g.emoji ? `${g.emoji} ` : ""}${g.title}`}
                                        label={t("Group name (an emoji first, if you like)")}
                                        onSave={(v) => renameGroup(g.id, v)}
                                        onCancel={() => setRenaming(null)}
                                        onDelete={g.items.length ? undefined : () => deleteGroup(g.id)}
                                      />
                                    </div>
                                  ) : (
                                    <h3 className="group/g flex items-center gap-2 bg-surface px-4 py-2 text-sm font-semibold text-ink-2">
                                      <span aria-hidden>{g.emoji}</span>
                                      <span className="min-w-0 truncate">{g.title}</span>
                                      <span className="text-xs font-normal tabular-nums text-subtle">
                                        {g.items.filter((i) => i.status === "done").length}/{g.items.length}
                                      </span>
                                      <button type="button" onClick={() => setRenaming(g.id)} aria-label={t("Rename: {name}", { name: g.title })} title={t("Rename")} className={smallBtn}>
                                        <PencilIcon className="h-3.5 w-3.5" />
                                      </button>
                                      {filtering ? null : (
                                        <button type="button" onClick={() => newItem(s.id, g.id)} className={`${smallBtn} ml-auto`}>
                                          + {t("Item")}
                                        </button>
                                      )}
                                    </h3>
                                  )}
                                  {items.length ? <ul className="divide-y divide-black/5">{items.map(itemRow)}</ul> : <p className="px-4 py-2.5 text-xs text-subtle">{t("No items yet.")}</p>}
                                </div>
                              );
                            })}
                            {filtering ? null : (
                              <div className="max-w-sm px-4 py-3">
                                <AddInline placeholder={t("New group, e.g. 🍎 Nutrition")} onAdd={(title) => addGroup(s.id, title)} />
                              </div>
                            )}
                          </div>
                        ) : null}
                      </section>
                    );
                  })}
                  {filtering ? null : (
                    <div className="max-w-sm">
                      <AddInline placeholder={t("New area of life")} onAdd={addSection} />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {editing ? <Editor editing={editing} sections={data.sections} onSave={save} onDelete={() => remove(editing.item.id)} onClose={() => setEditing(null)} /> : null}
      {importing ? (
        <ImportDialog
          hasData={rows.length > 0}
          onImport={(d) => {
            edit(() => d);
            setImporting(false);
          }}
          onClose={() => setImporting(false)}
        />
      ) : null}
    </div>
  );
}

export default function Page() {
  // The filters are read from the address, which a statically built page can only do inside Suspense.
  return (
    <RequireAuth>
      <Suspense>
        <ImprovementsPage />
      </Suspense>
    </RequireAuth>
  );
}
