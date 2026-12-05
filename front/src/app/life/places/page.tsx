"use client";

import { ChevronIcon, HomeIcon, inlineIcon } from "@/components/layout/icons";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActiveFilters,
  type ActiveFilter,
  FiltersPanel,
  FiltersToggle,
  listPick,
  listSearch,
  listSortSelect,
} from "@/features/shared/list-page";
import { useStoredState, useUrlFilters } from "@/features/shared/url-filters";
import { RequireAuth } from "@/components/auth/require-auth";
import { WORLD_COUNTRIES, codesOfLocations, countryName } from "@/features/life/places/countries";
import { PlacesMap, type MapPlace } from "@/features/life/places/map";
import {
  SORTS,
  WEEKEND_KM,
  countriesOf,
  distanceKm,
  emptyPlace,
  newId,
  norm,
  type Place,
  type Places,
  type PlacesResponse,
  type Sort,
  type StatusFilter,
  type Suggestion,
  type View,
  type WikiInfo,
} from "@/features/life/places/types";
import { apiFetch, type ApiError } from "@/lib/api";
import { useLang, useLocale, useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";
import { Edit, Editing, Row, chip, panel, smallBtn } from "@/features/life/places/ui";
import { PlaceCard, PlacePanel, pictureOf, useKm } from "@/features/life/places/cards";
import { IdeasState, Suggestions } from "@/features/life/places/suggestions";
import { CountriesEditor, Editor, HomeField } from "@/features/life/places/editors";

const COLLAPSED_KEY = "olivia.places.collapsed.v1";

/** Remembered between visits and kept in the address (url-filters.ts); the category row has its own chips. */
type PlaceFilters = { q: string; status: StatusFilter; category: string; country: string; weekend: boolean };

const NO_PLACE_FILTERS: PlaceFilters = { q: "", status: "all", category: "all", country: "all", weekend: false };

const PLACE_URL_KEYS = { q: "q", status: "status", category: "category", country: "country", weekend: "weekend" };

const IDEAS_KEY = "olivia.places.ideas.open";

/** Categories you folded, remembered in this browser (a convenience: everything works without it). */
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

function PlacesPage() {
  const t = useT();
  const locale = useLocale();
  const { token } = useAuth();
  const [lang] = useLang();
  const kmText = useKm();
  const [data, setData] = useState<Places>({ categories: [], dismissed: [], countries: [], home: "" });
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [ideasState, setIdeasState] = useState<IdeasState>({ fromAi: false, at: null, busy: false, error: null });
  const [ideasOpen, setIdeasOpen] = useState(() => typeof window !== "undefined" && window.localStorage.getItem(IDEAS_KEY) === "1");
  const [viewState, setViewState] = useStoredState<{ view: View }>("olivia.places.view", { view: "cards" });
  const view = viewState.view;
  const setView = (v: View) => setViewState({ view: v });
  const [countriesOpen, setCountriesOpen] = useState(false);
  const [editingHome, setEditingHome] = useState(false);
  const [wiki, setWiki] = useState<Record<string, WikiInfo>>({});
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useUrlFilters("olivia.places.filters", NO_PLACE_FILTERS, PLACE_URL_KEYS);
  const { q: query, status, category, country, weekend } = filters;
  const setCategory = (category: string) => setFilters({ category });
  const [sortState, setSortState] = useStoredState<{ sort: Sort }>("olivia.places.sort", { sort: "category" });
  const sort = sortState.sort;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  // Read lazily: this page renders only after login, in the browser.
  const [collapsed, setCollapsed] = useState<string[]>(() => (typeof window === "undefined" ? [] : readCollapsed()));
  const [thisYear] = useState(() => new Date().getFullYear());
  const latest = useRef<Places>(data);

  const fold = (next: string[]) => {
    setCollapsed(next);
    writeCollapsed(next);
  };
  const openIdeas = (open: boolean) => {
    setIdeasOpen(open);
    window.localStorage.setItem(IDEAS_KEY, open ? "1" : "0");
  };

  useEffect(() => {
    if (!token) return;
    let alive = true;
    apiFetch<PlacesResponse>("/life/places", { token })
      .then((d) => {
        if (!alive) return;
        latest.current = { categories: d.categories, dismissed: d.dismissed, countries: d.countries ?? [], home: d.home ?? "" };
        setData(latest.current);
        setSuggestions(d.suggestions);
        setIdeasState((s) => ({ ...s, fromAi: d.ideas_from_ai, at: d.ideas_at }));
        // Pictures come after the list, so the page doesn't wait for Wikipedia. Home comes along for its coordinates.
        const titles = [d.home ?? "", ...d.categories.flatMap((c) => c.items.map((p) => p.wiki)), ...d.suggestions.map((s) => s.wiki)].filter(Boolean);
        return apiFetch<Record<string, WikiInfo>>("/life/places/images", { token, method: "POST", body: JSON.stringify({ titles }) }).then((w) => alive && setWiki(w));
      })
      .catch(() => alive && setError("Could not load your places. Is the backend running?"))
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
    apiFetch("/life/places", { token: token ?? undefined, method: "PUT", body: JSON.stringify(next) })
      .then(() => setError(null))
      .catch(() => {
        if (latest.current === next) {
          latest.current = prev;
          setData(prev);
        }
        setError("Could not save — the change was undone.");
      });
  };

  /** Pictures for places added since the page loaded, or for new ideas. */
  function loadPictures(titles: string[]) {
    const wanted = titles.filter((title) => title && !wiki[title]);
    if (!wanted.length || !token) return;
    apiFetch<Record<string, WikiInfo>>("/life/places/images", { token, method: "POST", body: JSON.stringify({ titles: wanted }) })
      .then((w) => setWiki((prev) => ({ ...prev, ...w })))
      .catch(() => {});
  }

  function askAi() {
    if (!token) return;
    setIdeasState((s) => ({ ...s, busy: true, error: null }));
    apiFetch<PlacesResponse>(`/life/places/ideas?lang=${lang}`, { token, method: "POST" })
      .then((d) => {
        setSuggestions(d.suggestions);
        setIdeasState({ fromAi: d.ideas_from_ai, at: d.ideas_at, busy: false, error: null });
        loadPictures(d.suggestions.map((s) => s.wiki));
      })
      .catch((e: ApiError) => {
        const message = e.status === 429 ? "Gemini quota is used up — try again later" : e.status === 503 ? "AI is not set up on the server." : "AI couldn't come up with ideas — try again.";
        setIdeasState((s) => ({ ...s, busy: false, error: message }));
      });
  }

  const rows: Row[] = useMemo(() => data.categories.flatMap((c) => c.items.map((place) => ({ place, category: c }))), [data]);
  const visited = rows.filter((r) => r.place.visited);
  // Your own list of countries; until you make one, the ones the visited places are in.
  const fromPlaces = useMemo(() => codesOfLocations(rows.filter((r) => r.place.visited).map((r) => r.place.location)), [rows]);
  const myCountries = data.countries.length ? data.countries : fromPlaces;

  // Distance from home, when both home and the place have coordinates on Wikipedia.
  const homeAt = wiki[data.home];
  const hasHome = homeAt?.lat != null && homeAt?.lon != null;
  const kmOf = useCallback(
    (p: Place): number | null => {
      const at = wiki[p.wiki];
      if (!hasHome || at?.lat == null || at?.lon == null) return null;
      return distanceKm({ lat: homeAt.lat!, lon: homeAt.lon! }, { lat: at.lat, lon: at.lon });
    },
    [wiki, hasHome, homeAt],
  );

  const editPlace = useCallback(
    (id: string) => {
      const r = rows.find((x) => x.place.id === id);
      if (r) setEditing({ place: r.place, categoryId: r.category.id, isNew: false });
    },
    [rows],
  );
  const countries = useMemo(() => [...new Set(rows.flatMap((r) => countriesOf(r.place.location)))].sort((a, b) => a.localeCompare(b, locale)), [rows, locale]);
  const onList = new Set(rows.map((r) => r.place.wiki).filter(Boolean));
  const ideas = suggestions.filter((s) => !data.dismissed.includes(s.id) && !onList.has(s.wiki));

  const shown = useMemo(() => {
    const q = norm(query.trim());
    const kept = rows.filter(({ place, category: c }) => {
      const km = kmOf(place);
      return (
        (status === "all" || (status === "visited") === place.visited) &&
        (category === "all" || c.id === category) &&
        (country === "all" || countriesOf(place.location).includes(country) || place.location.includes(country)) &&
        (!weekend || (km != null && km <= WEEKEND_KM)) &&
        (!q || norm(`${place.name} ${place.location} ${place.group} ${place.note}`).includes(q))
      );
    });
    const byName = (a: Row, b: Row) => a.place.name.localeCompare(b.place.name, locale);
    if (sort === "name") return [...kept].sort(byName);
    if (sort === "location") return [...kept].sort((a, b) => a.place.location.localeCompare(b.place.location, locale) || byName(a, b));
    if (sort === "nearest") return [...kept].sort((a, b) => (kmOf(a.place) ?? Infinity) - (kmOf(b.place) ?? Infinity) || byName(a, b));
    return kept;
  }, [rows, status, category, country, weekend, query, sort, locale, kmOf]);
  const shownCount = shown.length;
  // The filters behind the Filters button, as chips you can remove while they're on.
  const placeFilters: ActiveFilter[] = [
    country !== "all" ? { label: t("Country: {v}", { v: country }), clear: () => setFilters({ country: "all" }) } : null,
    weekend ? { label: t("For a weekend"), clear: () => setFilters({ weekend: false }) } : null,
  ].filter((x) => x != null);

  const groups = useMemo(
    () => (sort === "category" ? data.categories.map((c) => ({ category: c, rows: shown.filter((r) => r.category.id === c.id) })).filter((g) => g.rows.length) : null),
    [sort, data.categories, shown],
  );

  // The map shows what the filters let through, wherever Wikipedia knows the coordinates.
  const mapPlaces: MapPlace[] = useMemo(
    () =>
      shown.flatMap(({ place, category: c }) => {
        const info = wiki[place.wiki];
        if (info?.lat == null || info?.lon == null) return [];
        return [{ id: place.id, name: place.name, location: place.location, visited: place.visited, lat: info.lat, lon: info.lon, image: pictureOf(place, wiki), emoji: c.emoji }];
      }),
    [shown, wiki],
  );
  const mapLabels = useMemo(() => ({ visited: t("Visited"), planned: t("Planned"), edit: t("Open it") }), [t]);

  const setVisited = (id: string, isVisited: boolean, year: number | null) =>
    edit((p) => ({ ...p, categories: p.categories.map((c) => ({ ...c, items: c.items.map((x) => (x.id === id ? { ...x, visited: isVisited, visited_year: isVisited ? year : null } : x)) })) }));

  function save(e: Editing) {
    edit((p) => {
      const without = p.categories.map((c) => ({ ...c, items: c.items.filter((x) => x.id !== e.place.id) }));
      return {
        ...p,
        categories: without.map((c) => {
          if (c.id !== e.categoryId) return c;
          // An edited place keeps its spot when it stays in its category; a new or moved one goes last.
          const old = p.categories.find((x) => x.id === c.id)?.items.findIndex((x) => x.id === e.place.id) ?? -1;
          const items = [...c.items];
          items.splice(old >= 0 ? old : items.length, 0, e.place);
          return { ...c, items };
        }),
      };
    });
    loadPictures([e.place.wiki]);
    setEditing(null);
  }

  function remove(id: string) {
    edit((p) => ({ ...p, categories: p.categories.map((c) => ({ ...c, items: c.items.filter((x) => x.id !== id) })) }));
    setEditing(null);
    setOpened(null);
  }

  function addIdea(s: Suggestion) {
    const place: Place = { ...emptyPlace(), id: newId(), name: s.name, location: s.location, wiki: s.wiki };
    edit((p) => ({ ...p, categories: p.categories.map((c) => (c.id === s.category ? { ...c, items: [...c.items, place] } : c)) }));
  }

  const saveHome = (home: string) => {
    edit((p) => ({ ...p, home }));
    loadPictures([home]);
    setEditingHome(false);
  };

  /** Picks a place still to go to among those shown, and brings it into view. */
  function surprise() {
    const planned = shown.filter((r) => !r.place.visited);
    if (!planned.length) return;
    const chosen = planned[Math.floor(Math.random() * planned.length)];
    const pick = chosen.place.id;
    if (view !== "cards") setView("cards");
    if (collapsed.includes(chosen.category.id)) fold(collapsed.filter((id) => id !== chosen.category.id));
    setHighlight(pick);
    requestAnimationFrame(() => document.getElementById(`place-${pick}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }

  const percent = rows.length ? Math.round((visited.length / rows.length) * 100) : 0;
  const filtering = status !== "all" || category !== "all" || country !== "all" || weekend || query.trim() !== "";
  const openRow = opened ? rows.find((r) => r.place.id === opened) : undefined;
  const card = (r: Row) => (
    <PlaceCard
      key={r.place.id}
      row={r}
      wiki={wiki}
      km={kmOf(r.place)}
      highlighted={highlight === r.place.id}
      onToggle={() => setVisited(r.place.id, true, thisYear)}
      onOpen={() => setOpened(r.place.id)}
    />
  );
  const cardGrid = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";
  const weekendCount = hasHome ? rows.filter((r) => !r.place.visited && (kmOf(r.place) ?? Infinity) <= WEEKEND_KM).length : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        {/* basis-64: on a phone the buttons move below instead of squeezing the title into a narrow column. */}
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="text-3xl font-semibold text-ink">{t("Must visit")}</h1>
          {/* The strip below counts what's visited; up here, what's still ahead (and how much of it is a weekend away). */}
          <p className="mt-1 text-sm text-muted">
            {loaded && rows.length
              ? [
                  t("{n} still to visit", { n: rows.filter((r) => !r.place.visited).length }),
                  weekendCount ? t("{n} within a weekend", { n: weekendCount }) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : t("Places and events: where you've been, and where you're going next.")}
          </p>
        </div>
        {loaded && data.categories.length ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={surprise} className="rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-sm font-medium text-ink-2 hover:bg-surface">
              {t("Where next?")}
            </button>
            <button
              type="button"
              onClick={() => setEditing({ place: emptyPlace(), categoryId: category !== "all" ? category : data.categories[0].id, isNew: true })}
              className="rounded-full bg-ink px-3.5 py-1.5 text-sm font-medium text-paper hover:bg-black"
            >
              + {t("Add a place")}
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
        <p className="text-sm text-subtle">{t("Loading…")}</p>
      ) : !data.categories.length ? null : (
        <>
          {/* One strip: how much of the list is done, the countries, and home (for distances). Each column alike. */}
          <section className={`${panel} grid gap-4 p-4 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-black/5`} aria-label={t("Visited")}>
            <div className="min-w-0 sm:pr-5">
              <p className="text-xs font-medium text-subtle">{t("Visited")}</p>
              <p className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tabular-nums text-ink">
                  {visited.length}
                  <span className="text-sm font-normal text-subtle"> / {rows.length}</span>
                </span>
                <span className="text-sm font-semibold tabular-nums text-emerald-700">{percent}%</span>
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-well" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={t("Visited")}>
                <div className="h-full w-full origin-left bg-emerald-500 transition-transform motion-reduce:transition-none" style={{ transform: `scaleX(${percent / 100})` }} />
              </div>
            </div>
            <div className="min-w-0 max-sm:border-t max-sm:border-black/5 max-sm:pt-4 sm:px-5">
              <p className="flex items-baseline gap-2">
                <span className="text-xs font-medium text-subtle">{data.countries.length ? t("My countries") : t("Countries on this list")}</span>
                <button type="button" onClick={() => setCountriesOpen(true)} className={`${smallBtn} ml-auto`}>
                  {data.countries.length ? t("Edit") : t("Mark all my countries")}
                </button>
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
                {myCountries.length}
                <span className="text-sm font-normal text-subtle"> / {WORLD_COUNTRIES}</span>
              </p>
              <p className="mt-1 truncate text-xs text-subtle" title={myCountries.map((c) => countryName(c, locale)).join(", ")}>
                {myCountries.map((c) => countryName(c, locale)).join(", ")}
              </p>
            </div>
            <div className="min-w-0 max-sm:border-t max-sm:border-black/5 max-sm:pt-4 sm:pl-5">
              <p className="flex items-baseline gap-2">
                <span className="text-xs font-medium text-subtle"><HomeIcon className={`${inlineIcon} mr-1`} />{t("Where I live")}</span>
                {!editingHome ? (
                  <button type="button" onClick={() => setEditingHome(true)} className={`${smallBtn} ml-auto`}>
                    {data.home ? t("Edit") : t("Set home")}
                  </button>
                ) : null}
              </p>
              {editingHome ? (
                <HomeField value={data.home} onSave={saveHome} onClose={() => setEditingHome(false)} />
              ) : data.home ? (
                <>
                  <p className="mt-1 truncate text-2xl font-semibold text-ink">{data.home}</p>
                  <p className="mt-1 text-xs text-subtle">
                    {hasHome ? t("{n} places to go within {km}", { n: weekendCount, km: kmText(WEEKEND_KM) }) : wiki[data.home] ? t("Wikipedia has no coordinates for it.") : t("Loading…")}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-xs text-subtle">{t("Set where you live to see how far each place is and what's close enough for a weekend.")}</p>
              )}
            </div>
          </section>

          <Suggestions
            items={ideas}
            categories={data.categories}
            wiki={wiki}
            ideas={ideasState}
            open={ideasOpen}
            onOpen={openIdeas}
            onAdd={addIdea}
            onDismiss={(s) => edit((p) => ({ ...p, dismissed: [...p.dismissed, s.id] }))}
            onAskAi={askAi}
          />

          {/* Row one: search, where you have or haven't been, the sort and the view; country and weekend wait behind Filters. */}
          <section className="space-y-2.5" aria-label={t("Filters")}>
            <div className="flex flex-wrap items-center gap-2">
              <input value={query} onChange={(e) => setFilters({ q: e.target.value })} placeholder={t("Search places…")} aria-label={t("Search places…")} className={listSearch} />
              <span className="inline-flex h-8 items-center rounded-full border border-black/10 bg-white p-0.5" role="group" aria-label={t("Status")}>
                {(
                  [
                    ["all", t("All"), rows.length],
                    ["planned", t("Where next"), rows.length - visited.length],
                    ["visited", t("Been there"), visited.length],
                  ] as const
                ).map(([value, label, n]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setFilters({ status: value })}
                    aria-pressed={status === value}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${status === value ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
                  >
                    {label} <span className="tabular-nums opacity-70">{n}</span>
                  </button>
                ))}
              </span>
              <FiltersToggle open={filtersOpen} onToggle={() => setFiltersOpen((o) => !o)} active={placeFilters.length} controls="place-filters" />
              <span className="ml-auto flex items-center gap-2">
                <select value={sort} onChange={(e) => setSortState({ sort: e.target.value as Sort })} aria-label={t("Sort")} className={listSortSelect}>
                  {SORTS.filter((s) => s.value !== "nearest" || hasHome).map((s) => (
                    <option key={s.value} value={s.value}>
                      {t(s.label)}
                    </option>
                  ))}
                </select>
                <span className="inline-flex shrink-0 items-center rounded-full border border-black/10 bg-white p-0.5" role="group" aria-label={t("View")}>
                  {(
                    [
                      ["cards", t("Cards")],
                      ["map", t("Map")],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setView(value)}
                      aria-pressed={view === value}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${view === value ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
                    >
                      {label}
                    </button>
                  ))}
                </span>
              </span>
            </div>
            {filtersOpen ? (
              <FiltersPanel id="place-filters">
                <select value={country} onChange={(e) => setFilters({ country: e.target.value })} aria-label={t("Country")} className={listPick(country !== "all")}>
                  <option value="all">{t("All countries")}</option>
                  {countries.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                {hasHome ? (
                  <button type="button" onClick={() => setFilters({ weekend: !weekend })} aria-pressed={weekend} className={chip(weekend)} title={t("Within {km} of home", { km: kmText(WEEKEND_KM) })}>
                    {t("For a weekend")}
                  </button>
                ) : (
                  <span className="text-xs text-muted">{t("Set where you live to filter places for a weekend.")}</span>
                )}
              </FiltersPanel>
            ) : null}
            {placeFilters.length || status !== "all" || category !== "all" || query.trim() ? (
              <ActiveFilters filters={placeFilters} shown={shownCount} onClearAll={() => setFilters(NO_PLACE_FILTERS)} />
            ) : null}
            <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={t("Category")}>
              <button type="button" onClick={() => setCategory("all")} aria-pressed={category === "all"} className={chip(category === "all")}>
                {t("All")}
              </button>
              {data.categories.map((c) => {
                const done = c.items.filter((x) => x.visited).length;
                return (
                  <button key={c.id} type="button" onClick={() => setCategory(category === c.id ? "all" : c.id)} aria-pressed={category === c.id} className={chip(category === c.id)}>
                    {c.emoji} {c.title}
                    <span className="tabular-nums opacity-70">
                      {done}/{c.items.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {view === "map" ? (
            <div className="space-y-2">
              <PlacesMap places={mapPlaces} countries={myCountries} labels={mapLabels} onEdit={(id) => setOpened(id)} />
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden /> {t("Visited")}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-600" aria-hidden /> {t("Planned")}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-4 rounded-sm bg-emerald-500/30 ring-1 ring-emerald-500/50" aria-hidden /> {t("Countries I've been to")}
                </span>
                {shown.length > mapPlaces.length ? (
                  <span className="text-subtle">{t("Not on the map: {n} (paintings, events, aurora…)", { n: shown.length - mapPlaces.length })}</span>
                ) : null}
              </p>
            </div>
          ) : !shown.length ? (
            <p className="text-sm text-subtle">{filtering ? t("Nothing matches these filters.") : t("Nothing here yet.")}</p>
          ) : (
            <div className="space-y-6">
              {groups ? (
                <>
                  <div className="flex justify-end">
                    <button type="button" onClick={() => fold(groups.every((g) => collapsed.includes(g.category.id)) ? [] : data.categories.map((c) => c.id))} className={smallBtn}>
                      {groups.every((g) => collapsed.includes(g.category.id)) ? t("Expand all") : t("Collapse all")}
                    </button>
                  </div>
                  {groups.map(({ category: c, rows: rs }) => {
                    const done = c.items.filter((x) => x.visited).length;
                    const open = !collapsed.includes(c.id);
                    return (
                      <section key={c.id} className="space-y-3">
                        <h2>
                          <button
                            type="button"
                            onClick={() => fold(open ? [...collapsed, c.id] : collapsed.filter((id) => id !== c.id))}
                            aria-expanded={open}
                            className="flex w-full items-center gap-3 rounded-xl py-1 text-left hover:bg-black/[0.02]"
                          >
                            <span className={`text-[10px] text-subtle transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`} aria-hidden>
                              <ChevronIcon className="h-3 w-3" />
                            </span>
                            <span className="text-lg font-semibold text-ink">
                              {c.emoji} {c.title}
                            </span>
                            <span className="shrink-0 text-xs tabular-nums text-subtle">
                              {done}/{c.items.length}
                            </span>
                            <span className="hidden h-1.5 max-w-40 flex-1 overflow-hidden rounded-full bg-well sm:block" aria-hidden>
                              <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${c.items.length ? (done / c.items.length) * 100 : 0}%` }} />
                            </span>
                          </button>
                        </h2>
                        {open ? <div className={cardGrid}>{rs.map(card)}</div> : null}
                      </section>
                    );
                  })}
                </>
              ) : (
                <div className={cardGrid}>{shown.map(card)}</div>
              )}
            </div>
          )}
        </>
      )}

      {openRow && !editing ? (
        <PlacePanel
          row={openRow}
          wiki={wiki}
          km={kmOf(openRow.place)}
          onVisited={(v, y) => setVisited(openRow.place.id, v, y)}
          onEdit={() => editPlace(openRow.place.id)}
          onClose={() => setOpened(null)}
        />
      ) : null}
      {editing ? (
        <Editor editing={editing} categories={data.categories} onSave={save} onDelete={() => remove(editing.place.id)} onClose={() => setEditing(null)} />
      ) : null}
      {countriesOpen ? (
        <CountriesEditor
          chosen={data.countries}
          fromPlaces={fromPlaces}
          onSave={(codes) => {
            edit((p) => ({ ...p, countries: codes }));
            setCountriesOpen(false);
          }}
          onClose={() => setCountriesOpen(false)}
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
        <PlacesPage />
      </Suspense>
    </RequireAuth>
  );
}
