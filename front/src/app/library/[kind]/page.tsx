"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { CloseIcon, inlineIcon, ThumbUpIcon } from "@/components/layout/icons";
import { NO_LIBRARY_FILTERS, useLibraryFilters } from "@/features/library/kind-filters";
import { useStoredState } from "@/features/shared/url-filters";
import {
  ActiveFilters,
  FiltersPanel,
  FiltersToggle,
  listChip,
  listPick,
  listSearch,
  listSortSelect,
  MoreMenu,
  menuItem,
  ShowMore,
  SortDirButton,
  SortHeader,
  usePaged,
  type SortDir,
} from "@/features/shared/list-page";
import { RecommendButton, SelectAllBox, SelectBox, SelectionBar, SelectMark, useRowSelection } from "@/features/shared/row-selection";

import { errorText } from "@/features/cinema/title-dialog";
import { Poster, Tags } from "@/features/cinema/ui";
import { AddBookDialog } from "@/features/library/add-dialog";
import { BookDialog } from "@/features/library/book-dialog";
import { libraryKindBySlug } from "@/features/library/nav";
import {
  applyBookDetails,
  formatDate,
  hasVolumes,
  READ_STATUSES,
  type LibraryDetails,
  type LibraryItem,
} from "@/features/library/types";
import { ReadersRating, ReadStatusPill, ScoreBadge } from "@/features/library/ui";
import { useLinkedItem } from "@/features/shared/linked-item";
import {
  investingMetaBadge,
  investingPrimarySaveActive,
  investingTableScrollWrap,
  investingToolbarBtn,
  scrollRow,
} from "@/features/investing/ui/investing-classes";
import { apiFetch } from "@/lib/api";
import { facetCounts } from "@/lib/facets";
import { offerUndo, putAllBack, putBack } from "@/lib/undo";
import { useLocale, useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";
import { useLibrary } from "@/state/library-store";
import { PosterGridSkeleton, TitlesTableSkeleton } from "@/components/skeletons/media";

type SortKey = "score" | "finished" | "title" | "author" | "year" | "pages" | "added";
const SORTS: { value: SortKey; label: string }[] = [
  { value: "score", label: "Your score" },
  { value: "finished", label: "Date finished" },
  { value: "title", label: "Title" },
  { value: "author", label: "Author" },
  { value: "year", label: "Published" },
  { value: "pages", label: "Pages" },
  { value: "added", label: "Recently added" },
];

/** The direction a sort starts in: best scores and newest dates first, titles and authors A–Z. A second click flips it. */
const defaultDir = (key: SortKey): SortDir => (key === "title" || key === "author" ? "asc" : "desc");

/** Values in the given direction; books without one go last either way, so they don't crowd the top. */
function byValue<V extends number | string>(a: V | null, b: V | null, dir: SortDir): number {
  const empty = (v: V | null) => v == null || v === "";
  if (empty(a) || empty(b)) return empty(a) && empty(b) ? 0 : empty(a) ? 1 : -1;
  const c = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
  return dir === "asc" ? c : -c;
}

function sortItems(list: LibraryItem[], key: SortKey, dir: SortDir): LibraryItem[] {
  const byTitle = (a: LibraryItem, b: LibraryItem) => a.title.localeCompare(b.title);
  return [...list].sort((a, b) => {
    switch (key) {
      case "title":
        return (dir === "asc" ? 1 : -1) * byTitle(a, b);
      case "author":
        return byValue(a.authors[0] ?? null, b.authors[0] ?? null, dir) || byTitle(a, b);
      case "finished":
        return byValue(a.finish_date, b.finish_date, dir) || byTitle(a, b);
      case "added":
        return byValue(a.added_at, b.added_at, dir) || byTitle(a, b);
      case "year":
        return byValue(a.year, b.year, dir) || byTitle(a, b);
      case "pages":
        return byValue(a.pages, b.pages, dir) || byTitle(a, b);
      default:
        // Like the Notion table: best score first, then most recently finished.
        return byValue(a.score, b.score, dir) || byValue(a.finish_date, b.finish_date, "desc") || byTitle(a, b);
    }
  });
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const sameBook = (a: LibraryItem, b: LibraryItem) =>
  a.kind === b.kind && norm(a.title) === norm(b.title) && (!a.authors.length || !b.authors.length || norm(a.authors[0]) === norm(b.authors[0]));

type Dialog = { mode: "add" } | { mode: "edit"; item: LibraryItem; isNew: boolean } | null;
type ImportPreview = { fresh: LibraryItem[]; duplicates: number; skipped: number; fileName: string };

export default function LibraryKindPage() {
  const params = useParams<{ kind: string }>();
  const meta = libraryKindBySlug(params.kind);
  const { token } = useAuth();
  const { items, googleEnabled, isLoaded, loadError, update } = useLibrary();
  const tr = useT();
  const locale = useLocale();

  // Filters, sort and view are remembered per type (kind-filters.ts); the filters are in the address too.
  const [f, setFilters] = useLibraryFilters(params.kind);
  const { q: query, status, genre, finished: finishedYear, rec: onlyRecommended, missing: onlyMissing } = f;
  const [sortState, setSortState] = useStoredState<{ key: SortKey; dir: SortDir }>(`olivia.library.${params.kind}.sort`, { key: "score", dir: "desc" });
  const { key: sort, dir: sortDir } = sortState;
  // Another column starts in its natural direction; the same one again flips it.
  const sortBy = (key: SortKey) => setSortState(key === sort ? { key, dir: sortDir === "asc" ? "desc" : "asc" } : { key, dir: defaultDir(key) });
  const [viewState, setViewState] = useStoredState<{ view: "table" | "covers" }>(`olivia.library.${params.kind}.view`, { view: "table" });
  const view = viewState.view;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [fill, setFill] = useState({ open: false, replace: false, done: 0, total: 0, running: false });
  const fileRef = useRef<HTMLInputElement>(null);

  const mine = useMemo(() => (meta ? items.filter((t) => t.kind === meta.kind) : []), [items, meta]);
  // A book opened from global search (?open=<id>).
  const { linked, dismiss } = useLinkedItem(mine);
  const editing = dialog?.mode === "edit" ? dialog : linked ? { mode: "edit" as const, item: linked, isNew: false } : null;
  // Whether a book passes the filters; `skip` leaves one out, for that filter's own counts (see facetCounts).
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (t: LibraryItem, skip?: "status" | "genre" | "finished") =>
      (skip === "status" || status === "all" || t.status === status) &&
      (skip === "genre" || !genre || t.genres.includes(genre)) &&
      (skip === "finished" || !finishedYear || t.finish_date.startsWith(finishedYear)) &&
      (!onlyRecommended || t.recommended) &&
      (!onlyMissing || !t.source_id) &&
      (!q || [t.title, t.original_title, ...t.authors, ...t.genres, t.publisher].some((s) => s.toLowerCase().includes(q)));
  }, [query, status, genre, finishedYear, onlyRecommended, onlyMissing]);

  const genres = useMemo(
    () => [...facetCounts(mine, (t) => matches(t, "genre"), (t) => t.genres, genre)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    [mine, matches, genre],
  );
  // Years finished, newest first, with how many books each would show.
  const years = useMemo(
    () =>
      [...facetCounts(mine, (t) => matches(t, "finished"), (t) => [t.finish_date.slice(0, 4) || null], finishedYear || null)].sort((a, b) =>
        b[0].localeCompare(a[0]),
      ),
    [mine, matches, finishedYear],
  );
  const statusCounts = useMemo(() => facetCounts(mine, (t) => matches(t, "status"), (t) => [t.status]), [mine, matches]);
  const statusTotal = useMemo(() => [...statusCounts.values()].reduce((a, n) => a + n, 0), [statusCounts]);

  const visible = useMemo(() => sortItems(mine.filter((t) => matches(t)), sort, sortDir), [mine, matches, sort, sortDir]);
  // A long list draws its first hundred, then a hundred more at a time; changing a filter or the sort starts over.
  const paged = usePaged(visible, JSON.stringify([f, sort, sortDir]));
  const shown = paged.shown;
  // Edit: a click picks titles instead of opening them, to delete several at once.
  const selection = useRowSelection(mine, visible);
  // The filters behind the Filters button, each shown as a chip you can remove when it's on.
  const activeExtra = [
    genre ? { label: tr("Genre: {v}", { v: genre }), clear: { genre: "" } } : null,
    finishedYear ? { label: tr("Finished in {year}", { year: finishedYear }), clear: { finished: "" } } : null,
    onlyRecommended ? { label: tr("Recommended"), clear: { rec: false } } : null,
    onlyMissing ? { label: tr("No details"), clear: { missing: false } } : null,
  ].filter((x) => x != null);
  const anyFilter = activeExtra.length > 0 || status !== "all" || query.trim() !== "";

  if (!meta) {
    return (
      <p className="text-sm text-muted">
        {tr("Unknown page.")} <Link href="/library" className="underline">{tr("Back to Library")}</Link>
      </p>
    );
  }
  const kind = meta.kind;
  const volumes = hasVolumes(kind);
  const unmatched = mine.filter((t) => !t.source_id).length;
  const scored = mine.filter((t) => t.score != null);
  const avg = scored.length ? scored.reduce((a, t) => a + (t.score ?? 0), 0) / scored.length : null;

  async function saveItem(t: LibraryItem) {
    await update((list) => (list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? t : x)) : [t, ...list]));
  }

  async function toggleRecommended(t: LibraryItem) {
    try {
      await update((list) => list.map((x) => (x.id === t.id ? { ...x, recommended: !x.recommended } : x)));
    } catch (e) {
      setNotice({ tone: "error", text: tr(errorText(e, "Could not save.")) });
    }
  }

  /** What a click on a row, card or poster does: opens it, or picks it while editing. */
  function openOrPick(t: LibraryItem, range = false) {
    if (selection.on) selection.toggle(t.id, range);
    else setDialog({ mode: "edit", item: t, isNew: false });
  }

  async function deletePicked() {
    const gone = items.map((item, index) => ({ item, index })).filter(({ item }) => item.kind === kind && selection.has(item.id));
    if (!gone.length) return;
    const ids = new Set(gone.map((g) => g.item.id));
    try {
      await update((list) => list.filter((x) => !ids.has(x.id)));
      selection.stop();
      setNotice(null);
      const text = gone.length === 1 ? tr("Deleted “{title}”", { title: gone[0].item.title }) : tr("Deleted {n} titles", { n: gone.length });
      offerUndo("/library", text, () => {
        update((list) => putAllBack(list, gone)).catch((e) => setNotice({ tone: "error", text: tr(errorText(e, "Could not save.")) }));
      });
    } catch (e) {
      // The titles are back in the list and still picked, so Delete can be pressed again.
      setNotice({ tone: "error", text: tr(errorText(e, "Could not save.")) });
    }
  }

  async function onImportFile(file: File) {
    setImporting(true);
    setNotice(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await apiFetch<{ rows: LibraryItem[]; skipped: number }>(`/library/import?kind=${kind}`, { token: token ?? undefined, method: "POST", body });
      const fresh: LibraryItem[] = [];
      let duplicates = 0;
      for (const r of res.rows) {
        if (items.some((t) => sameBook(t, r)) || fresh.some((t) => sameBook(t, r))) duplicates += 1;
        else fresh.push(r);
      }
      setPreview({ fresh, duplicates, skipped: res.skipped, fileName: file.name });
    } catch (e) {
      setNotice({ tone: "error", text: tr(errorText(e, "Import failed.")) });
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function confirmImport() {
    if (!preview) return;
    try {
      await update((list) => [...preview.fresh, ...list]);
      const n = preview.fresh.length;
      setNotice({ tone: "ok", text: tr("Added {n} titles.", { n }) + " " + tr("Use “Fill covers & details” to add covers, pages and descriptions.") });
      setPreview(null);
    } catch (e) {
      setNotice({ tone: "error", text: tr(errorText(e, "Could not save the import.")) });
    }
  }

  async function runFill() {
    const targets = mine.filter((t) => fill.replace || !t.source_id);
    setFill((f) => ({ ...f, running: true, done: 0, total: targets.length }));
    const found = new Map<string, LibraryDetails>();
    let failed = false;
    for (let i = 0; i < targets.length; i += 20) {
      const chunk = targets.slice(i, i + 20);
      try {
        const res = await apiFetch<(LibraryDetails | null)[]>("/library/match-many", {
          token: token ?? undefined,
          method: "POST",
          body: JSON.stringify(chunk.map((t) => ({ id: t.id, kind: t.kind, title: t.title, authors: t.authors, source: t.source, source_id: t.source_id }))),
        });
        res.forEach((d, j) => d && found.set(chunk[j].id, d));
      } catch (e) {
        setNotice({ tone: "error", text: tr(errorText(e, "Lookup failed.")) });
        failed = true;
        break;
      }
      setFill((f) => ({ ...f, done: Math.min(i + 20, targets.length) }));
    }
    try {
      if (found.size) await update((list) => list.map((t) => (found.has(t.id) ? applyBookDetails(t, found.get(t.id)!, fill.replace) : t)));
      if (!failed) {
        const missed = targets.length - found.size;
        setNotice({
          tone: "ok",
          text:
            tr("Filled {n} titles.", { n: found.size }) +
            (missed
              ? " " + tr("{n} had no match — catalogues rarely list Ukrainian editions: open them and use “Find cover & details” with the English title.", { n: missed })
              : ""),
        });
      }
    } catch (e) {
      setNotice({ tone: "error", text: tr(errorText(e, "Could not save.")) });
    }
    setFill((f) => ({ ...f, running: false, open: false }));
  }

  const chip = listChip;
  const pickClass = listPick;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* The count is on the tab already; these are the two numbers the tab doesn't say. */}
        <div className={scrollRow}>
          {avg != null ? <span className={investingMetaBadge}>{tr("Average ★ {v}", { v: avg.toFixed(1) })}</span> : null}
          <span className={investingMetaBadge}>{tr("{n} recommended", { n: mine.filter((t) => t.recommended).length })}</span>
        </div>
        <div className="flex items-center gap-2">
          {/* Import and the catalogue fill are occasional: one menu, so "Add" is the only button that asks for attention. */}
          <MoreMenu label={importing ? tr("Reading…") : undefined} count={unmatched ? unmatched : undefined} title={unmatched ? tr("{n} without covers or details", { n: unmatched }) : undefined}>
            {(close) => (
              <>
                <button
                  type="button"
                  role="menuitem"
                  disabled={importing}
                  onClick={() => {
                    close();
                    fileRef.current?.click();
                  }}
                  className={menuItem}
                >
                  {tr("Import CSV / XLSX")}
                </button>
                {mine.length ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      setFill((x) => ({ ...x, open: true }));
                    }}
                    className={menuItem}
                  >
                    {tr("Fill covers & details")}
                    {unmatched ? <span className="tabular-nums text-subtle">{unmatched}</span> : null}
                  </button>
                ) : null}
              </>
            )}
          </MoreMenu>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,.xlsm"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onImportFile(file);
            }}
          />
          {mine.length ? (
            <button type="button" onClick={selection.on ? selection.stop : selection.start} aria-pressed={selection.on} className={investingToolbarBtn} title={tr("Select several to delete")}>
              {selection.on ? tr("Done") : tr("Edit")}
            </button>
          ) : null}
          <button type="button" onClick={() => setDialog({ mode: "add" })} className={investingPrimarySaveActive}>
            + {tr(meta.add)}
          </button>
        </div>
      </div>

      {loadError ? <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800">{tr(loadError)}</p> : null}
      {notice ? (
        <p className={`flex items-start justify-between gap-3 rounded-xl px-4 py-2.5 text-sm ${notice.tone === "ok" ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-800"}`}>
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label={tr("Dismiss")} className="opacity-60 hover:opacity-100">
            <CloseIcon className="h-4 w-4" />
          </button>
        </p>
      ) : null}

      {preview ? (
        <div className="rounded-2xl border border-black/5 bg-surface p-4">
          <p className="text-sm font-medium text-ink">
            {preview.fileName}: {tr("{n} new titles", { n: preview.fresh.length })}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {[
              preview.duplicates ? tr("{n} already in your library (skipped)", { n: preview.duplicates }) : "",
              preview.skipped ? tr("{n} rows without a title", { n: preview.skipped }) : "",
            ]
              .filter(Boolean)
              .join(" · ") || tr("Nothing to skip.")}
          </p>
          {preview.fresh.length ? (
            <p className="mt-2 line-clamp-2 text-xs text-subtle">
              {preview.fresh.slice(0, 12).map((t) => t.title).join(" · ")}
              {preview.fresh.length > 12 ? " …" : ""}
            </p>
          ) : null}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => void confirmImport()} disabled={!preview.fresh.length} className={investingPrimarySaveActive}>
              {tr("Add {n}", { n: preview.fresh.length })}
            </button>
            <button type="button" onClick={() => setPreview(null)} className={investingToolbarBtn}>
              {tr("Cancel")}
            </button>
          </div>
        </div>
      ) : null}

      {fill.open ? (
        <div className="rounded-2xl border border-black/5 bg-surface p-4">
          <p className="text-sm font-medium text-ink">{tr("Fill covers, pages, year and descriptions")}</p>
          <p className="mt-0.5 text-xs text-muted">
            {tr("Matched by title and author on {where}. Your score, status, date, ✓ and notes are never changed.", {
              where: googleEnabled ? "Google Books + Open Library" : "Open Library",
            })}
            {" " + tr("Translated titles no catalogue knows get a second try under their original title, found by Wikidata or Gemini.")}
            {googleEnabled ? "" : " " + tr("Adding GOOGLE_BOOKS_API_KEY to back/.env helps with Ukrainian editions.")}
          </p>
          <label className="mt-2 flex items-center gap-2 text-xs text-ink-2">
            <input
              type="checkbox"
              checked={fill.replace}
              onChange={(e) => setFill((f) => ({ ...f, replace: e.target.checked }))}
              disabled={fill.running}
              className="accent-accent"
            />
            {tr("Also refresh titles already matched, and replace my authors and genres with the catalogue’s")}
          </label>
          <div className="mt-3 flex items-center gap-2">
            <button type="button" onClick={() => void runFill()} disabled={fill.running} className={investingPrimarySaveActive}>
              {fill.running
                ? tr("Matching {done} / {total}…", { done: fill.done, total: fill.total })
                : tr("Fill {n} titles", { n: fill.replace ? mine.length : unmatched })}
            </button>
            {!fill.running ? (
              <button type="button" onClick={() => setFill((f) => ({ ...f, open: false }))} className={investingToolbarBtn}>
                {tr("Cancel")}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Row one is what you reach for every visit; the rest waits behind Filters, and shows as chips while it's on. */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={query}
            onChange={(e) => setFilters({ q: e.target.value })}
            placeholder={tr("Search title, author, genre…")}
            aria-label={tr("Search title, author, genre…")}
            className={listSearch}
          />
          <div className={`${scrollRow} sm:contents`}>
            <button type="button" onClick={() => setFilters({ status: "all" })} className={chip(status === "all")} aria-pressed={status === "all"}>
              {tr("All")} <span className="ml-1 tabular-nums opacity-60">{statusTotal}</span>
            </button>
            {READ_STATUSES.filter((s) => statusCounts.get(s.value) || status === s.value).map((s) => (
              <button key={s.value} type="button" onClick={() => setFilters({ status: s.value })} className={chip(status === s.value)} aria-pressed={status === s.value}>
                {tr(s.label)} <span className="ml-1 tabular-nums opacity-60">{statusCounts.get(s.value) ?? 0}</span>
              </button>
            ))}
            <FiltersToggle open={filtersOpen} onToggle={() => setFiltersOpen((o) => !o)} active={activeExtra.length} controls="kind-filters" />
          </div>
          <span className="ml-auto flex items-center gap-2">
            <select
              value={sort}
              onChange={(e) => {
                const key = e.target.value as SortKey;
                setSortState({ key, dir: defaultDir(key) });
              }}
              className={listSortSelect}
              aria-label={tr("Sort by")}
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {tr("Sort: {v}", { v: tr(s.label) })}
                </option>
              ))}
            </select>
            <SortDirButton dir={sortDir} onFlip={() => setSortState({ key: sort, dir: sortDir === "asc" ? "desc" : "asc" })} />
            <span className="inline-flex rounded-full border border-black/10 bg-white p-0.5">
              {(["table", "covers"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setViewState({ view: v })}
                  aria-pressed={view === v}
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${view === v ? "bg-ink text-paper" : "text-muted"}`}
                >
                  {v === "table" ? tr("Table") : tr("Covers")}
                </button>
              ))}
            </span>
          </span>
        </div>

        {filtersOpen ? (
          <FiltersPanel id="kind-filters">
            {genres.length ? (
              <select value={genre} onChange={(e) => setFilters({ genre: e.target.value })} className={pickClass(!!genre)} aria-label={tr("Genre")}>
                <option value="">{tr("All genres")}</option>
                {genres.map(([g, n]) => (
                  <option key={g} value={g}>
                    {g} ({n})
                  </option>
                ))}
              </select>
            ) : null}
            {years.length ? (
              <select value={finishedYear} onChange={(e) => setFilters({ finished: e.target.value })} className={pickClass(!!finishedYear)} aria-label={tr("Year finished")}>
                <option value="">{tr("Any year")}</option>
                {years.map(([y, n]) => (
                  <option key={y} value={y}>
                    {tr("Finished in {year}", { year: y })} ({n})
                  </option>
                ))}
              </select>
            ) : null}
            <button type="button" onClick={() => setFilters({ rec: !onlyRecommended })} className={chip(onlyRecommended)} aria-pressed={onlyRecommended}>
              <ThumbUpIcon className={`${inlineIcon} mr-1`} />
              {tr("Recommended")}
            </button>
            {unmatched || onlyMissing ? (
              <button
                type="button"
                onClick={() => setFilters({ missing: !onlyMissing })}
                className={chip(onlyMissing)}
                aria-pressed={onlyMissing}
                title={tr("Not matched in a catalogue: no cover, pages or description")}
              >
                {tr("No details")} <span className="ml-1 tabular-nums opacity-60">{unmatched}</span>
              </button>
            ) : null}
          </FiltersPanel>
        ) : null}

        {anyFilter ? (
          <ActiveFilters
            filters={activeExtra.map((x) => ({ label: x.label, clear: () => setFilters(x.clear) }))}
            shown={visible.length}
            onClearAll={() => setFilters(NO_LIBRARY_FILTERS)}
          />
        ) : null}
      </div>

      {!isLoaded ? (
        view === "table" ? <TitlesTableSkeleton cover="h-[72px] w-12" /> : <PosterGridSkeleton />
      ) : !mine.length ? (
        <div className="rounded-2xl border border-dashed border-black/10 bg-white/70 px-6 py-10 text-center">
          <p className="text-sm font-medium text-ink">{tr("Nothing here yet")}</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">
            {tr("Add one from the search, or import your Notion table: ••• → Export → Markdown & CSV, then upload the .csv here. Title, Genre (Jenre), Status, Score (⭐), Author, Finish date and the checkbox are recognised.")}
          </p>
        </div>
      ) : !visible.length ? (
        <p className="text-sm text-subtle">{tr("Nothing matches these filters.")}</p>
      ) : view === "table" ? (
        <>
        {/* Phones: a compact card per title instead of the table. Tap to open it. */}
        <ul className="space-y-2 sm:hidden">
          {shown.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => openOrPick(t)}
                aria-pressed={selection.on ? selection.has(t.id) : undefined}
                className={`flex w-full gap-3 rounded-2xl border p-2.5 text-left shadow-lift active:bg-surface ${
                  selection.on && selection.has(t.id) ? "border-accent bg-accent-soft" : "border-black/5 bg-white/90"
                }`}
              >
                {selection.on ? <SelectMark on={selection.has(t.id)} className="self-center" /> : null}
                <Poster src={t.cover} title={t.title} className="h-[84px] w-14 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm font-medium leading-snug text-ink">{t.title}</span>
                      {t.authors.length ? <span className="block truncate text-[11px] text-subtle">{t.authors.join(", ")}</span> : null}
                    </span>
                    <span className="shrink-0">
                      <ScoreBadge score={t.score} />
                    </span>
                  </span>
                  <span className="mt-1 block truncate text-xs text-muted">
                    {[
                      formatDate(t.finish_date, locale),
                      volumes
                        ? t.volumes_read != null
                          ? `${t.volumes_read}${t.volumes_total ? ` / ${t.volumes_total}` : ""} ${tr("Volumes").toLowerCase()}`
                          : ""
                        : t.pages
                          ? `${t.pages} ${tr("Pages").toLowerCase()}`
                          : "",
                      t.genres.slice(0, 2).join(", "),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <ReadStatusPill status={t.status} />
                    {t.source_rating != null ? <ReadersRating rating={t.source_rating} votes={t.source_votes} /> : null}
                    {t.recommended ? (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-on-strong">
                        <ThumbUpIcon className="h-3 w-3" on />
                        {tr("Rec.")}
                      </span>
                    ) : null}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className={`${investingTableScrollWrap} hidden sm:block`}>
          <table className="w-full min-w-[1060px] text-left text-sm">
            <thead className="bg-surface text-[11px] text-subtle">
              <tr>
                {selection.on ? (
                  <th className="w-12 px-1 py-2 font-medium">
                    <SelectAllBox selection={selection} />
                  </th>
                ) : (
                  <th className="w-12 px-1 py-2 font-medium" title={tr("I recommend it")}>
                    <span className="sr-only">{tr("Recommended")}</span>
                    <ThumbUpIcon className="mx-auto h-3.5 w-3.5" />
                  </th>
                )}
                <SortHeader label={tr("Title")} sortKey="title" sort={sort} dir={sortDir} onSort={sortBy} />
                <SortHeader label={tr("Author")} sortKey="author" sort={sort} dir={sortDir} onSort={sortBy} />
                <th className="px-3 py-2 font-medium">{tr("Genre")}</th>
                <th className="px-3 py-2 font-medium">{tr("Status")}</th>
                {/* Your score and the readers' sit side by side, as in Cinematography, so the two are easy to compare. */}
                <SortHeader label={tr("Score")} sortKey="score" sort={sort} dir={sortDir} onSort={sortBy} />
                <th className="px-3 py-2 font-medium" title={tr("Readers’ average on the catalogue")}>
                  {tr("Readers")}
                </th>
                <SortHeader label={tr("Finished")} sortKey="finished" sort={sort} dir={sortDir} onSort={sortBy} />
                {volumes ? (
                  <th className="px-3 py-2 font-medium">{tr("Volumes")}</th>
                ) : (
                  <SortHeader label={tr("Pages")} sortKey="pages" sort={sort} dir={sortDir} onSort={sortBy} />
                )}
                <SortHeader label={tr("Published")} sortKey="year" sort={sort} dir={sortDir} onSort={sortBy} />
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 bg-white">
              {shown.map((t) => (
                <tr
                  key={t.id}
                  tabIndex={0}
                  aria-label={t.title}
                  aria-selected={selection.on ? selection.has(t.id) : undefined}
                  className={`cursor-pointer align-middle transition ${selection.on ? "select-none" : ""} ${
                    selection.on && selection.has(t.id) ? "bg-accent-soft" : "hover:bg-surface focus-visible:bg-surface"
                  }`}
                  onClick={(e) => openOrPick(t, e.shiftKey)}
                  onKeyDown={(e) => {
                    if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      openOrPick(t, e.shiftKey);
                    }
                  }}
                >
                  <td className="px-1 py-2.5" onClick={(e) => e.stopPropagation()}>
                    {selection.on ? (
                      <SelectBox selection={selection} id={t.id} title={t.title} />
                    ) : (
                      <RecommendButton on={t.recommended} title={t.title} onToggle={() => void toggleRecommended(t)} />
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-2.5">
                      <Poster src={t.cover} title={t.title} className="h-[72px] w-12 shrink-0" />
                      <span className="min-w-0">
                        <span className="block font-medium text-ink">{t.title}</span>
                        {t.original_title && t.original_title !== t.title ? <span className="block text-xs text-subtle">{t.original_title}</span> : null}
                        {t.notes ? <span className="mt-0.5 line-clamp-1 block text-xs text-muted">{t.notes}</span> : null}
                      </span>
                    </span>
                  </td>
                  <td className="max-w-[180px] px-3 py-2.5 text-ink-2">{t.authors.join(", ") || <span className="text-subtle">—</span>}</td>
                  <td className="max-w-[200px] px-3 py-2.5">
                    <Tags items={t.genres} max={3} />
                  </td>
                  <td className="px-3 py-2.5">
                    <ReadStatusPill status={t.status} />
                  </td>
                  <td className="px-3 py-2">
                    <ScoreBadge score={t.score} size="lg" />
                  </td>
                  <td className="px-3 py-2.5">
                    <ReadersRating rating={t.source_rating} votes={t.source_votes} size="lg" />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-ink-2">{formatDate(t.finish_date, locale) || "—"}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-ink-2">
                    {volumes
                      ? t.volumes_read != null
                        ? `${t.volumes_read}${t.volumes_total ? ` / ${t.volumes_total}` : ""}`
                        : "—"
                      : (t.pages ?? "—")}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-ink-2">{t.year ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {shown.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={(e) => openOrPick(t, e.shiftKey)}
                aria-pressed={selection.on ? selection.has(t.id) : undefined}
                className="group block w-full text-left"
              >
                <span className={`relative block rounded-md ${selection.on && selection.has(t.id) ? "ring-3 ring-accent" : ""}`}>
                  {selection.on ? <SelectMark on={selection.has(t.id)} className="absolute bottom-1.5 right-1.5 z-10" /> : null}
                  <Poster src={t.cover} title={t.title} className="aspect-[2/3] w-full text-2xl shadow-sm transition group-hover:-translate-y-0.5 group-hover:shadow-md" />
                  {t.score != null ? (
                    <span className="absolute left-1.5 top-1.5">
                      <ScoreBadge score={t.score} />
                    </span>
                  ) : null}
                  {t.recommended ? (
                    <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-md bg-accent px-1.5 py-0.5 text-[11px] font-semibold text-on-strong">
                      <ThumbUpIcon className="h-3 w-3" on />
                      {tr("Rec.")}
                    </span>
                  ) : null}
                </span>
                <span className="mt-1.5 block truncate text-sm font-medium text-ink">{t.title}</span>
                <span className="block truncate text-xs text-subtle">
                  {t.authors.join(", ")}
                  {t.status !== "read" ? ` · ${tr(READ_STATUSES.find((s) => s.value === t.status)?.label ?? "")}` : ""}
                </span>
                {t.source_rating != null ? (
                  <span className="mt-0.5 block">
                    <ReadersRating rating={t.source_rating} votes={t.source_votes} />
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      )}

      <ShowMore shown={shown.length} total={visible.length} onMore={paged.showMore} />

      <SelectionBar selection={selection} total={visible.length} onDelete={() => void deletePicked()} />

      {dialog?.mode === "add" ? (
        <AddBookDialog
          kind={kind}
          googleEnabled={googleEnabled}
          existing={items}
          onClose={() => setDialog(null)}
          onPick={(t) => setDialog({ mode: "edit", item: t, isNew: true })}
          onOpenExisting={(t) => setDialog({ mode: "edit", item: t, isNew: false })}
        />
      ) : null}
      {editing ? (
        <BookDialog
          key={editing.item.id}
          initial={editing.item}
          isNew={editing.isNew}
          onClose={() => {
            setDialog(null);
            dismiss();
          }}
          onSave={saveItem}
          onDelete={
            editing.isNew
              ? undefined
              : async () => {
                  const gone = editing.item;
                  const at = items.findIndex((x) => x.id === gone.id);
                  await update((list) => list.filter((x) => x.id !== gone.id));
                  offerUndo("/library", tr("Deleted “{title}”", { title: gone.title }), () => void update((list) => putBack(list, gone, at)));
                }
          }
        />
      ) : null}
    </div>
  );
}
