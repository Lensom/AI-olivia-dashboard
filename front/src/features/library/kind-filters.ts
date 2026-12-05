"use client";

/* What a Library type page (Books, Comics…) filters by, and where each filter goes in the address (see url-filters.ts). */

import type { LibraryStatus } from "@/features/library/types";
import { useUrlFilters, type UrlKeys } from "@/features/shared/url-filters";

export type LibraryFilters = {
  q: string;
  status: LibraryStatus | "all";
  genre: string;
  finished: string;
  rec: boolean;
  /** Not matched in a catalogue: no cover, pages or description. */
  missing: boolean;
};

export const NO_LIBRARY_FILTERS: LibraryFilters = { q: "", status: "all", genre: "", finished: "", rec: false, missing: false };

const URL_KEYS: UrlKeys<LibraryFilters> = { q: "q", status: "status", genre: "genre", finished: "finished", rec: "rec", missing: "missing" };

/** The filters of one type page: from the address if it has any, else as you last left them. */
export const useLibraryFilters = (slug: string) => useUrlFilters(`olivia.library.${slug}.filters`, NO_LIBRARY_FILTERS, URL_KEYS);
