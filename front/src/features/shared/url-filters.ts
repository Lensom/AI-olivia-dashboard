"use client";

/*
 * What a list page (Films, Books…) remembers between visits. Filters live in the address, so "Films, watched, 2025"
 * can be reopened from a link, and in localStorage per page, so coming back through the tab restores them.
 * The view and the sort are only remembered. Each page renders in the browser only (RequireAuth waits for the
 * token), so the saved values are read on the first render, without a flash.
 */

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

/** Filters are flat: text fields (a search, a status, a year) and on/off toggles. */
type Flat = Record<string, string | boolean>;

/** Which address key each filter goes under (`open`, a title opened from search, is never one of them). */
export type UrlKeys<F extends Flat> = { [K in keyof F]: string };

function fromUrl<F extends Flat>(p: URLSearchParams, empty: F, keys: UrlKeys<F>): F {
  const out = { ...empty };
  for (const field of Object.keys(empty) as (keyof F)[]) {
    const raw = p.get(keys[field]);
    if (raw == null) continue;
    out[field] = (typeof empty[field] === "boolean" ? raw === "1" : raw) as F[keyof F];
  }
  return out;
}

function writeUrl<F extends Flat>(f: F, empty: F, keys: UrlKeys<F>) {
  const p = new URLSearchParams(window.location.search);
  for (const field of Object.keys(empty) as (keyof F)[]) {
    const key = keys[field];
    p.delete(key);
    const v = f[field];
    // Only what differs from "no filter" goes in, so an unfiltered page keeps a clean address.
    if (typeof v === "boolean" ? v : String(v).trim() && v !== empty[field]) p.set(key, v === true ? "1" : String(v));
  }
  const qs = p.toString();
  // replaceState, not a navigation: typing in search shouldn't fill the history. Next keeps useSearchParams in step.
  window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback;
  } catch {
    return fallback;
  }
}

/** A value kept in localStorage under `key` (an object, merged over `initial` so new fields get their default). */
export function useStoredState<T extends object>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => read(key, initial));
  const set = (v: T) => {
    setValue(v);
    try {
      window.localStorage.setItem(key, JSON.stringify(v));
    } catch {
      // Private mode or a full disk: the choice still holds until the page closes.
    }
  };
  return [value, set];
}

/** A page's filters: from the address if it has any, else as you last left them (saved under `storeKey`). */
export function useUrlFilters<F extends Flat>(storeKey: string, empty: F, keys: UrlKeys<F>): [F, (patch: Partial<F>) => void] {
  const params = useSearchParams();
  const [filters, setFilters] = useState<F>(() =>
    Object.values(keys).some((k) => params.has(k)) ? fromUrl(params, empty, keys) : read(storeKey, empty),
  );

  // Restored from storage: show it in the address too, so the page can be shared or bookmarked as it is.
  useEffect(() => {
    writeUrl(filters, empty, keys);
    // Once, on arrival; later changes write the address themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (patch: Partial<F>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    try {
      window.localStorage.setItem(storeKey, JSON.stringify(next));
    } catch {
      // Not saved; the address still holds it.
    }
    writeUrl(next, empty, keys);
  };
  return [filters, set];
}
