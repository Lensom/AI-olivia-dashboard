"use client";

import { AlertIcon, ChevronIcon, inlineIcon, PencilIcon, StarIcon } from "@/components/layout/icons";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import {
  SORTS,
  STATUSES,
  emptyItem,
  hostOf,
  nextStatus,
  parseImport,
  statusMeta,
  type Group,
  type Improvements,
  type Item,
  type Section,
  type Sort,
  type StatusFilter,
} from "@/features/life/improvements/types";
import { isWebLink, newId, norm } from "@/features/life/places/types";
import { apiFetch } from "@/lib/api";
import { ActiveFilters, listSearch, listSortSelect } from "@/features/shared/list-page";
import { useStoredState, useUrlFilters } from "@/features/shared/url-filters";
import { useLocale, useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";

type ImprovementFilters = { q: string; status: StatusFilter; area: string };
const NO_IMPROVEMENT_FILTERS: ImprovementFilters = { q: "", status: "all", area: "all" };
const IMPROVEMENT_URL_KEYS = { q: "q", status: "status", area: "area" };

const field = "min-w-0 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-base outline-none focus:border-black/25 sm:text-sm";
const list = "overflow-hidden rounded-2xl border border-black/5 bg-white/90 shadow-card";
const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card";
const chip = (on: boolean) =>
  `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${on ? "border-ink bg-ink text-paper" : "border-black/10 bg-white text-ink-2 hover:bg-surface"}`;
const smallBtn = "rounded px-1.5 py-0.5 text-xs text-subtle hover:bg-sunken hover:text-ink";

type Edit = (change: (d: Improvements) => Improvements) => void;
type Row = { item: Item; group: Group; section: Section };
type Editing = { item: Item; sectionId: string; groupId: string; isNew: boolean };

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

/** Done, in progress and not started as one bar. */
function StackedBar({ done, progress, total, className = "h-2" }: { done: number; progress: number; total: number; className?: string }) {
  const pct = (n: number) => (total ? (n / total) * 100 : 0);
  return (
    <span className={`flex overflow-hidden rounded-full bg-well ${className}`} aria-hidden>
      <span className="h-full bg-emerald-500" style={{ width: `${pct(done)}%` }} />
      <span className="h-full bg-amber-400" style={{ width: `${pct(progress)}%` }} />
    </span>
  );
}

const countOf = (items: Item[]) => ({
  total: items.length,
  done: items.filter((i) => i.status === "done").length,
  progress: items.filter((i) => i.status === "in_progress").length,
});
const itemsOf = (s: Section) => s.groups.flatMap((g) => g.items);

/** The status as a circle: empty not started, half yellow underway, green with a tick achieved. A tap moves it on. */
function StatusButton({ status, name, onClick, small = false }: { status: Item["status"]; name: string; onClick: () => void; small?: boolean }) {
  const t = useT();
  const meta = statusMeta(status);
  const look =
    status === "done"
      ? "border-emerald-500 bg-emerald-500 text-white"
      : status === "in_progress"
        ? "border-amber-400 bg-[linear-gradient(90deg,#fbbf24_50%,#fff_50%)] text-transparent"
        : "border-black/20 bg-white text-transparent hover:border-black/40";
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${t(meta.label)} · ${t("Tap to move on: not started → in progress → done")}`}
      aria-label={`${name}: ${t(meta.label)}`}
      className={`flex shrink-0 items-center justify-center rounded-full border-2 font-bold leading-none transition-colors motion-reduce:transition-none ${small ? "h-[18px] w-[18px] text-[10px]" : "mt-px h-[22px] w-[22px] text-[12px]"} ${look}`}
    >
      ✓
    </button>
  );
}

/** One habit or goal as a line: status, name with its details after it, then the note and links. Tapping the text edits it. */
function ItemRow({ row, showGroup, highlighted, onStatus, onFocus, onEdit }: { row: Row; showGroup: boolean; highlighted: boolean; onStatus: () => void; onFocus: () => void; onEdit: () => void }) {
  const t = useT();
  const { item } = row;
  return (
    <li id={`item-${item.id}`} className={`group flex items-start gap-3 px-4 py-2.5 transition-colors motion-reduce:transition-none ${highlighted ? "bg-sky-50 ring-2 ring-inset ring-sky-300" : "hover:bg-surface"}`}>
      <StatusButton status={item.status} name={item.name} onClick={onStatus} />
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onEdit} title={t("Edit")} className="block w-full text-left text-[15px] leading-snug [overflow-wrap:anywhere]">
          <span className={`font-semibold ${item.status === "done" ? "text-positive" : "text-ink"}`}>{item.name}</span>
          {item.details ? <span className="text-subtle"> — {item.details}</span> : null}
        </button>
        {item.note || item.links.length || showGroup ? (
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            {showGroup ? (
              <span className="text-subtle">
                {row.group.emoji} {row.group.title}
              </span>
            ) : null}
            {item.note ? <span className="rounded-md bg-background px-1.5 py-0.5 text-muted [overflow-wrap:anywhere]">{item.note}</span> : null}
            {item.links.map((l) => (
              <a key={l} href={l} target="_blank" rel="noreferrer" className="rounded-full border border-black/10 px-2 py-0.5 text-[11px] text-ink-2 hover:bg-white">
                {hostOf(l)} ↗
              </a>
            ))}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onFocus}
        aria-pressed={item.focus}
        aria-label={item.focus ? t("Remove from focus: {name}", { name: item.name }) : t("Focus on: {name}", { name: item.name })}
        title={item.focus ? t("In focus") : t("Focus on it")}
        className={`shrink-0 text-base leading-none transition motion-reduce:transition-none ${item.focus ? "text-amber-500" : "text-subtle hover:text-amber-400 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 [@media(hover:none)]:opacity-100"}`}
      >
        <StarIcon on={!!item.focus} className="h-4 w-4" />
      </button>
    </li>
  );
}

function Editor({ editing, sections, onSave, onDelete, onClose }: { editing: Editing; sections: Section[]; onSave: (e: Editing) => void; onDelete: () => void; onClose: () => void }) {
  const t = useT();
  const [draft, setDraft] = useState(editing);
  const [links, setLinks] = useState(editing.item.links.join("\n"));
  const first = useRef<HTMLInputElement>(null);
  const set = (change: Partial<Item>) => setDraft((d) => ({ ...d, item: { ...d.item, ...change } }));
  const linkList = links.split(/\s+/).map((s) => s.trim()).filter(Boolean);
  const badLink = linkList.some((l) => !isWebLink(l));
  const groups = sections.find((s) => s.id === draft.sectionId)?.groups ?? [];

  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const label = (text: string, input: React.ReactNode) => (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted">{text}</span>
      {input}
    </label>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={editing.isNew ? t("Add an item") : t("Edit item")}
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.item.name.trim() || badLink || !draft.groupId) return;
          onSave({ ...draft, item: { ...draft.item, name: draft.item.name.trim(), details: draft.item.details.trim(), links: linkList } });
        }}
        className="max-h-[90vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
      >
        <h2 className="text-lg font-semibold text-ink">{editing.isNew ? t("Add an item") : t("Edit item")}</h2>
        {label(t("Name"), <input ref={first} required maxLength={300} value={draft.item.name} onChange={(e) => set({ name: e.target.value })} className={`${field} w-full`} />)}
        {label(t("Details"), <textarea maxLength={2000} rows={2} value={draft.item.details} onChange={(e) => set({ details: e.target.value })} className={`${field} w-full`} />)}
        <div className="grid grid-cols-2 gap-2">
          {label(
            t("Area"),
            <select
              value={draft.sectionId}
              onChange={(e) => setDraft((d) => ({ ...d, sectionId: e.target.value, groupId: sections.find((s) => s.id === e.target.value)?.groups[0]?.id ?? "" }))}
              className={`${field} w-full`}
            >
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>,
          )}
          {label(
            t("Group"),
            <select value={draft.groupId} onChange={(e) => setDraft((d) => ({ ...d, groupId: e.target.value }))} className={`${field} w-full`}>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.emoji} {g.title}
                </option>
              ))}
            </select>,
          )}
        </div>
        <div className="space-y-1">
          <span className="text-xs font-medium text-muted">{t("Status")}</span>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("Status")}>
            {STATUSES.map((s) => (
              <button
                key={s.value}
                type="button"
                role="radio"
                aria-checked={draft.item.status === s.value}
                onClick={() => set({ status: s.value })}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${draft.item.status === s.value ? `${s.pill} ring-2 ring-black/20` : "bg-white text-muted ring-1 ring-black/10"}`}
              >
                <span className={`h-2 w-2 rounded-full ${s.dot}`} aria-hidden />
                {t(s.label)}
              </button>
            ))}
          </div>
        </div>
        {label(
          t("Links (one per line)"),
          <textarea rows={2} value={links} onChange={(e) => setLinks(e.target.value)} placeholder="https://…" aria-invalid={badLink} className={`${field} w-full ${badLink ? "border-rose-400" : ""}`} />,
        )}
        {badLink ? <p className="text-xs text-rose-700">{t("A link must start with http:// or https://")}</p> : null}
        {label(t("Note"), <textarea maxLength={4000} rows={2} value={draft.item.note} onChange={(e) => set({ note: e.target.value })} placeholder={t("What works, what doesn't, the next step…")} className={`${field} w-full`} />)}
        <label className="flex items-center gap-2 text-sm text-ink-2">
          <input type="checkbox" checked={draft.item.focus} onChange={(e) => set({ focus: e.target.checked })} />
          {t("In focus")}
        </label>
        <div className="flex items-center gap-2 pt-1">
          {editing.isNew ? null : (
            <button type="button" onClick={onDelete} className="rounded-full px-3 py-1.5 text-sm text-rose-700 hover:bg-rose-50">
              {t("Delete")}
            </button>
          )}
          <button type="button" onClick={onClose} className="ml-auto rounded-full px-3 py-1.5 text-sm text-muted hover:bg-sunken">
            {t("Cancel")}
          </button>
          <button type="submit" disabled={!draft.item.name.trim() || badLink || !draft.groupId} className="rounded-full bg-ink px-4 py-1.5 text-sm font-medium text-paper disabled:opacity-40">
            {t("Save")}
          </button>
        </div>
      </form>
    </div>
  );
}

function ImportDialog({ hasData, onImport, onClose }: { hasData: boolean; onImport: (d: Improvements) => void; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const parsed = useMemo(() => {
    if (!text.trim()) return null;
    try {
      return parseImport(text);
    } catch {
      return null;
    }
  }, [text]);
  const count = parsed ? parsed.sections.reduce((a, s) => a + itemsOf(s).length, 0) : 0;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={t("Import from JSON")} className="w-full max-w-lg space-y-3 rounded-2xl bg-white p-5 shadow-2xl">
        <h2 className="text-lg font-semibold text-ink">{t("Import from JSON")}</h2>
        <p className="text-xs text-muted">{t("Sections → groups (emoji, title) → items (name, details, status: todo / in_progress / done, links).")}</p>
        <textarea autoFocus rows={10} value={text} onChange={(e) => (setText(e.target.value), setError(null))} placeholder='{ "sections": [ … ] }' aria-label={t("Import from JSON")} className={`${field} w-full font-mono text-xs`} />
        {error ? <p className="text-xs text-rose-700">{t(error)}</p> : parsed ? <p className="text-xs text-emerald-800">{t("Ready: {s} areas, {n} items.", { s: parsed.sections.length, n: count })}</p> : null}
        {hasData ? <p className="text-xs text-amber-800"><AlertIcon className={`${inlineIcon} mr-1`} />{t("This replaces the current list.")}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1.5 text-sm text-muted hover:bg-sunken">
            {t("Cancel")}
          </button>
          <button
            type="button"
            disabled={!text.trim()}
            onClick={() => {
              try {
                onImport(parseImport(text));
              } catch (e) {
                setError(e instanceof Error ? e.message : "This isn't valid JSON.");
              }
            }}
            className="rounded-full bg-ink px-4 py-1.5 text-sm font-medium text-paper disabled:opacity-40"
          >
            {t("Import")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** "🍎 Харчування" -> its emoji and title. */
function splitEmoji(text: string): { emoji: string; title: string } {
  const m = text.trim().match(/^(\p{Extended_Pictographic}[️‍\p{Extended_Pictographic}]*)\s*(.*)$/u);
  return m ? { emoji: m[1], title: m[2] || text.trim() } : { emoji: "", title: text.trim() };
}

/** A title in place: Enter saves, Esc or leaving the field cancels. An empty area or group can be deleted here. */
function RenameField({ value, label, onSave, onCancel, onDelete }: { value: string; label: string; onSave: (v: string) => void; onCancel: () => void; onDelete?: () => void }) {
  const t = useT();
  const [text, setText] = useState(value);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onSave(text.trim());
      }}
      className="flex min-w-0 flex-1 items-center gap-1.5"
    >
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        maxLength={170}
        aria-label={label}
        className={`${field} min-w-0 flex-1 py-1`}
      />
      <button type="submit" disabled={!text.trim()} className="rounded-full bg-ink px-3 py-1 text-xs font-medium text-paper disabled:opacity-40">
        {t("Save")}
      </button>
      <button type="button" onClick={onCancel} className={smallBtn}>
        {t("Cancel")}
      </button>
      {onDelete ? (
        <button type="button" onClick={onDelete} className="rounded px-1.5 py-0.5 text-xs text-rose-700 hover:bg-rose-50">
          {t("Delete")}
        </button>
      ) : null}
    </form>
  );
}

/** A one-line form: a name, Enter adds it. */
function AddInline({ placeholder, onAdd }: { placeholder: string; onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onAdd(name.trim());
        setName("");
      }}
      className="flex gap-2"
    >
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={150} placeholder={placeholder} aria-label={placeholder} className="min-w-0 flex-1 rounded-full border border-dashed border-black/15 bg-white/70 px-3.5 py-1.5 text-base outline-none focus:border-black/30 sm:text-xs" />
    </form>
  );
}

function ImprovementsPage() {
  const t = useT();
  const locale = useLocale();
  const { token } = useAuth();
  const [data, setData] = useState<Improvements>({ sections: [] });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
  const latest = useRef<Improvements>(data);

  const fold = (next: string[]) => {
    setCollapsed(next);
    writeCollapsed(next);
  };

  useEffect(() => {
    if (!token) return;
    let alive = true;
    apiFetch<Improvements>("/life/improvements", { token })
      .then((d) => {
        if (!alive) return;
        latest.current = { sections: d.sections };
        setData(latest.current);
      })
      .catch(() => alive && setError("Could not load your list. Is the backend running?"))
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, [token]);

  /** Applies a change right away and saves it; puts the list back if saving fails. */
  const edit: Edit = (change) => {
    const prev = latest.current;
    const next = change(prev);
    latest.current = next;
    setData(next);
    apiFetch("/life/improvements", { token: token ?? undefined, method: "PUT", body: JSON.stringify(next) })
      .then(() => setError(null))
      .catch(() => {
        if (latest.current === next) {
          latest.current = prev;
          setData(prev);
        }
        setError("Could not save — the change was undone.");
      });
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
    edit((d) => ({ sections: d.sections.map((s) => ({ ...s, groups: s.groups.map((g) => ({ ...g, items: g.items.filter((i) => i.id !== id) })) })) }));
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
    edit((d) => ({ sections: d.sections.filter((s) => s.id !== id) }));
    setRenaming(null);
  };
  const deleteGroup = (id: string) => {
    edit((d) => ({ sections: d.sections.map((s) => ({ ...s, groups: s.groups.filter((g) => g.id !== id) })) }));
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
        <p className="text-sm text-subtle">{t("Loading…")}</p>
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
