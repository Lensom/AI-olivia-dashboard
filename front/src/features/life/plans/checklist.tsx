"use client";

/* The checklist view of Plans: groups of goals with sub-goals for one year, collapsing finished ones. */

import { useMemo, useState } from "react";
import {
  carriedKey,
  carriedOver,
  checklistCount,
  isFinished,
  newId,
  percent,
  type Group,
  type Item,
  type SubItem,
  type Year,
} from "@/features/life/plans/types";
import { InlineEdit, Menu } from "@/features/shared/inline-edit";
import { useT } from "@/lib/i18n";
import { Bar, btn, card, chip, field, step } from "@/features/life/plans/ui";

// ---- Checklist ----

/** Changes one goal or sub-goal wherever it is; `null` removes it. */
export function mapEntry(groups: Group[], id: string, change: (x: SubItem) => SubItem | null): Group[] {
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

export const HIDE_DONE_KEY = "olivia.plans.hideDone";

export function ChecklistView({
  year,
  years,
  onChange,
  onRemove,
  onPaste,
}: {
  year: Year;
  years: Year[];
  onChange: (change: (g: Group[]) => Group[]) => void;
  /** A delete, offered back in the "Undo" toast with `text`. */
  onRemove: (change: (g: Group[]) => Group[], text: string) => void;
  onPaste: () => void;
}) {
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
          <h2 className="text-xl font-semibold text-ink">{year.title || year.year}</h2>
          <span className="ml-auto text-sm tabular-nums text-muted">{t("{done} of {total} done", { done: count.done, total: count.total })}</span>
          <span className="text-2xl font-semibold tabular-nums text-ink">{percent(count)}%</span>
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
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${full ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-black/10 bg-white text-ink-2 hover:bg-surface"}`}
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
        <div className={`${card} space-y-3 p-6 text-sm text-muted`}>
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
              onRemoveEntry={(id, title) => onRemove((gs) => mapEntry(gs, id, () => null), t("Deleted “{title}”", { title }))}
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
              onDelete={() => onRemove((gs) => gs.filter((x) => x.id !== g.id), t("Deleted “{title}”", { title: g.title || "—" }))}
            />
          ))}
          {newGroup ?? (
            <button type="button" onClick={() => setAddingGroup(true)} className="w-full rounded-2xl border border-dashed border-black/15 p-4 text-sm text-subtle hover:border-black/30 hover:text-ink">
              + {t("New group")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function GroupCard({
  group,
  index,
  total,
  groups,
  year,
  hideDone,
  carried,
  onEntry,
  onRemoveEntry,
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
  onRemoveEntry: (id: string, title: string) => void;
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
          <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-emerald-600 text-[12px] font-bold text-on-strong" aria-hidden>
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
          className={`mt-px flex h-[22px] w-[22px] shrink-0 cursor-pointer items-center justify-center rounded-full border-2 text-[13px] font-bold leading-none transition-colors motion-reduce:transition-none peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-1 ${
            x.done ? "border-emerald-600 bg-emerald-600 text-on-strong" : "border-black/20 bg-white text-transparent hover:border-black/45"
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
            <span className="min-w-0 truncate text-[15px] text-ink">{x.text}</span>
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
          <label htmlFor={`p-${x.id}`} className={`min-w-0 flex-1 cursor-pointer text-[15px] leading-snug ${x.done ? "text-subtle line-through decoration-black/30" : "text-ink"}`}>
            {x.text}
            {kids.length ? (
              // A category shows how much of it is done; green once everything under it is.
              <span className={`ml-2 inline-block rounded-full px-1.5 py-px align-[1px] text-[11px] font-medium tabular-nums no-underline ${kidsDone === kids.length ? "bg-emerald-100 text-emerald-800" : "bg-black/5 text-subtle"}`}>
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
            { label: t("Delete"), onClick: () => onRemoveEntry(x.id, x.text), danger: true },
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
            <h3 className="min-w-0 truncate text-lg font-semibold text-ink">{group.title || t("Goals")}</h3>
            <span className="text-xs tabular-nums text-subtle">
              {count.done}/{count.total}
            </span>
            <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-black/5 sm:block" aria-hidden>
              <span className="block h-full rounded-full bg-emerald-600" style={{ width: `${percent(count)}%` }} />
            </span>
          </>
        )}
        <span className="ml-auto flex items-center gap-1">
          {full ? (
            <button type="button" onClick={() => setOpened(false)} className="rounded px-1.5 py-0.5 text-xs text-subtle hover:bg-sunken hover:text-ink">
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
        {hidden ? <li className="py-1.5 text-xs text-subtle">{t("Done and hidden: {n}", { n: hidden })}</li> : null}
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
          <button type="button" onClick={() => setAdding(true)} className="rounded px-1 py-0.5 text-sm text-subtle hover:text-ink">
            + {t("Goal")}
          </button>
        )}
      </div>
    </section>
  );
}
