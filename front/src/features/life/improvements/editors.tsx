"use client";

/** Improvements' dialogs: editing one item, and importing the whole list from JSON. */

import { AlertIcon, inlineIcon } from "@/components/layout/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  itemsOf,
  STATUSES,
  parseImport,
  type Improvements,
  type Item,
  type Section,
} from "@/features/life/improvements/types";
import { isWebLink } from "@/features/life/places/types";
import { useT } from "@/lib/i18n";

import { field, type Editing } from "@/features/life/improvements/ui";

export function Editor({ editing, sections, onSave, onDelete, onClose }: { editing: Editing; sections: Section[]; onSave: (e: Editing) => void; onDelete: () => void; onClose: () => void }) {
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

export function ImportDialog({ hasData, onImport, onClose }: { hasData: boolean; onImport: (d: Improvements) => void; onClose: () => void }) {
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
