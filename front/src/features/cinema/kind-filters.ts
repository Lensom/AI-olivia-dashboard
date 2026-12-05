"use client";

/* What a type page (Films, Series…) filters by, and where each filter goes in the address (see url-filters.ts). */

import type { CinemaStatus } from "@/features/cinema/types";
import { useUrlFilters, type UrlKeys } from "@/features/shared/url-filters";

export { useStoredState } from "@/features/shared/url-filters";

export type KindFilters = {
  q: string;
  status: CinemaStatus | "all";
  genre: string;
  released: string;
  watched: string;
  rec: boolean;
  cinema: boolean;
  fresh: boolean;
};

export const NO_FILTERS: KindFilters = { q: "", status: "all", genre: "", released: "", watched: "", rec: false, cinema: false, fresh: false };

// `new` is "new seasons out".
const URL_KEYS: UrlKeys<KindFilters> = { q: "q", status: "status", genre: "genre", released: "released", watched: "watched", rec: "rec", cinema: "cinema", fresh: "new" };

/** The filters of one type page: from the address if it has any, else as you last left them. */
export const useKindFilters = (slug: string) => useUrlFilters(`olivia.cinema.${slug}.filters`, NO_FILTERS, URL_KEYS);
