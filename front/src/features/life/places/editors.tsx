"use client";

/* Dialogs of Must visit: editing a place, setting where you live, and choosing visited countries. */

import { useEffect, useMemo, useRef, useState } from "react";
import { ALL_CODES, WORLD_COUNTRIES, countryName } from "@/features/life/places/countries";
import { isWebLink, norm, type Place, type PlaceCategory } from "@/features/life/places/types";
import { useLocale, useT } from "@/lib/i18n";
import { Editing, field } from "@/features/life/places/ui";
import { visitYears } from "@/features/life/places/cards";

export function Editor({ editing, categories, onSave, onDelete, onClose }: { editing: Editing; categories: PlaceCategory[]; onSave: (e: Editing) => void; onDelete: () => void; onClose: () => void }) {
  const t = useT();
  const [draft, setDraft] = useState(editing);
  const [thisYear] = useState(() => new Date().getFullYear());
  const first = useRef<HTMLInputElement>(null);
  const set = (change: Partial<Place>) => setDraft((d) => ({ ...d, place: { ...d.place, ...change } }));
  const badImage = draft.place.image.trim() !== "" && !isWebLink(draft.place.image);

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
        aria-label={editing.isNew ? t("Add a place") : t("Edit place")}
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.place.name.trim() || badImage) return;
          onSave({ ...draft, place: { ...draft.place, name: draft.place.name.trim(), location: draft.place.location.trim(), wiki: draft.place.wiki.trim(), image: draft.place.image.trim() } });
        }}
        className="max-h-[90vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
      >
        <h2 className="text-lg font-semibold text-ink">{editing.isNew ? t("Add a place") : t("Edit place")}</h2>
        {label(t("Name"), <input ref={first} required maxLength={300} value={draft.place.name} onChange={(e) => set({ name: e.target.value })} className={`${field} w-full`} />)}
        {label(t("Location"), <input maxLength={200} value={draft.place.location} onChange={(e) => set({ location: e.target.value })} placeholder={t("City, country")} className={`${field} w-full`} />)}
        <div className="grid grid-cols-2 gap-2">
          {label(
            t("Category"),
            <select value={draft.categoryId} onChange={(e) => setDraft((d) => ({ ...d, categoryId: e.target.value }))} className={`${field} w-full`}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.title}
                </option>
              ))}
            </select>,
          )}
          {label(t("Group (optional)"), <input maxLength={100} value={draft.place.group} onChange={(e) => set({ group: e.target.value })} className={`${field} w-full`} />)}
        </div>
        {label(t("Wikipedia article in English, for the picture"), <input maxLength={200} value={draft.place.wiki} onChange={(e) => set({ wiki: e.target.value })} placeholder="Eiffel Tower" className={`${field} w-full`} />)}
        {label(
          t("Your own picture link (optional)"),
          <input maxLength={2000} value={draft.place.image} onChange={(e) => set({ image: e.target.value })} placeholder="https://…" aria-invalid={badImage} className={`${field} w-full ${badImage ? "border-rose-400" : ""}`} />,
        )}
        {badImage ? <p className="text-xs text-rose-700">{t("A link must start with http:// or https://")}</p> : null}
        {label(t("Note"), <textarea maxLength={2000} rows={2} value={draft.place.note} onChange={(e) => set({ note: e.target.value })} className={`${field} w-full`} />)}
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-ink-2">
            <input type="checkbox" checked={draft.place.visited} onChange={(e) => set({ visited: e.target.checked, visited_year: e.target.checked ? (draft.place.visited_year ?? thisYear) : null })} />
            {t("Visited")}
          </label>
          {draft.place.visited ? (
            <label className="ml-auto flex items-center gap-2 text-sm text-ink-2">
              {t("Year of the visit")}
              <select value={draft.place.visited_year ?? ""} onChange={(e) => set({ visited_year: e.target.value ? Number(e.target.value) : null })} className={field}>
                <option value="">—</option>
                {visitYears(thisYear).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
        <div className="flex items-center gap-2 pt-1">
          {editing.isNew ? null : (
            <button type="button" onClick={onDelete} className="rounded-full px-3 py-1.5 text-sm text-rose-700 hover:bg-rose-50">
              {t("Delete")}
            </button>
          )}
          <button type="button" onClick={onClose} className="ml-auto rounded-full px-3 py-1.5 text-sm text-muted hover:bg-sunken">
            {t("Cancel")}
          </button>
          <button type="submit" disabled={!draft.place.name.trim() || badImage} className="rounded-full bg-ink px-4 py-1.5 text-sm font-medium text-paper disabled:opacity-40">
            {t("Save")}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Home, set in place: an English Wikipedia article for a city, whose coordinates give the distances. */
export function HomeField({ value, onSave, onClose }: { value: string; onSave: (v: string) => void; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState(value);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(text.trim());
      }}
      className="mt-1 flex gap-1.5"
    >
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        maxLength={200}
        placeholder="Amsterdam"
        aria-label={t("Home city, as its Wikipedia article in English")}
        className={`${field} w-full`}
      />
      <button type="submit" className="shrink-0 rounded-full bg-ink px-3 text-xs font-medium text-paper">
        {t("Save")}
      </button>
    </form>
  );
}

/** Every country you've been to: searchable, with the ones your visited places are in offered first. */
export function CountriesEditor({ chosen, fromPlaces, onSave, onClose }: { chosen: string[]; fromPlaces: string[]; onSave: (codes: string[]) => void; onClose: () => void }) {
  const t = useT();
  const locale = useLocale();
  // A first list starts from the countries of the places you've been to.
  const [picked, setPicked] = useState<Set<string>>(() => new Set(chosen.length ? chosen : fromPlaces));
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    search.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const all = useMemo(() => ALL_CODES.map((code) => ({ code, name: countryName(code, locale) })).sort((a, b) => a.name.localeCompare(b.name, locale)), [locale]);
  const q = norm(query.trim());
  const listed = all.filter((c) => !q || norm(c.name).includes(q) || c.code.toLowerCase() === q);
  const missing = fromPlaces.filter((c) => !picked.has(c));
  const toggle = (code: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={t("My countries")} className="flex max-h-[90vh] w-full max-w-md flex-col gap-3 rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-baseline gap-2">
          <h2 className="text-lg font-semibold text-ink">{t("My countries")}</h2>
          <span className="text-sm tabular-nums text-subtle">
            {picked.size} / {WORLD_COUNTRIES}
          </span>
        </div>
        {missing.length ? (
          <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            {t("From the places you've visited: {list}.", { list: missing.map((c) => countryName(c, locale)).join(", ") })}{" "}
            <button type="button" onClick={() => setPicked((prev) => new Set([...prev, ...missing]))} className="font-semibold underline underline-offset-2">
              {t("Add them")}
            </button>
          </p>
        ) : null}
        <input ref={search} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Find a country…")} aria-label={t("Find a country…")} className={`${field} w-full`} />
        {picked.size ? (
          <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
            {[...picked]
              .map((code) => ({ code, name: countryName(code, locale) }))
              .sort((a, b) => a.name.localeCompare(b.name, locale))
              .map((c) => (
                <button key={c.code} type="button" onClick={() => toggle(c.code)} className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-900 hover:bg-emerald-200" title={t("Remove")}>
                  {c.name} ✕
                </button>
              ))}
          </div>
        ) : null}
        <ul className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-black/5">
          {listed.map((c) => (
            <li key={c.code}>
              <label className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm text-ink-2 hover:bg-surface">
                <input type="checkbox" checked={picked.has(c.code)} onChange={() => toggle(c.code)} />
                {c.name}
              </label>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onClose} className="ml-auto rounded-full px-3 py-1.5 text-sm text-muted hover:bg-sunken">
            {t("Cancel")}
          </button>
          <button type="button" onClick={() => onSave([...picked].sort())} className="rounded-full bg-ink px-4 py-1.5 text-sm font-medium text-paper">
            {t("Save")}
          </button>
        </div>
      </div>
    </div>
  );
}
