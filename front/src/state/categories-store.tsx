"use client";

import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "./auth-store";

export type Category = { id: number; name: string; slug: string };
export type Subcategory = { id: number; category_id: number; name: string; slug: string; sort_order?: number };

type CategoriesStore = {
  categories: Category[];
  subcategoriesByCategoryId: Record<number, Subcategory[]>;
  isLoading: boolean;
  isSubcategoriesLoadingByCategoryId: Record<number, boolean>;
  refresh: () => Promise<void>;
  create: (name: string) => Promise<void>;
  refreshSubcategories: (categoryId: number) => Promise<void>;
  /** Every category's subcategories in one request (the menus on every page). */
  refreshAllSubcategories: () => Promise<void>;
  createSubcategory: (categoryId: number, name: string) => Promise<void>;
  reorderSubcategories: (categoryId: number, orderedIds: number[]) => Promise<void>;
};

const CategoriesContext = createContext<CategoriesStore | null>(null);

/** Waits before each new try at loading the menu. */
const MENU_RETRY_MS = [2_000, 5_000, 15_000];

export function CategoriesProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setLoading] = useState(false);
  const [subcategoriesByCategoryId, setSubcategoriesByCategoryId] = useState<
    Record<number, Subcategory[]>
  >({});
  const [isSubcategoriesLoadingByCategoryId, setIsSubcategoriesLoadingByCategoryId] = useState<
    Record<number, boolean>
  >({});

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiFetch<Category[]>("/categories", { token });
      setCategories(res);
    } finally {
      setLoading(false);
    }
  }, [token]);

  const create = useCallback(
    async (name: string) => {
      if (!token) return;
      const created = await apiFetch<Category>("/categories", {
        token,
        method: "POST",
        body: JSON.stringify({ name }),
      });
      setCategories((prev) => [created, ...prev]);
    },
    [token],
  );

  const refreshSubcategories = useCallback(
    async (categoryId: number) => {
      if (!token) return;
      setIsSubcategoriesLoadingByCategoryId((prev) => ({ ...prev, [categoryId]: true }));
      try {
        const res = await apiFetch<Subcategory[]>(`/categories/${categoryId}/subcategories`, { token });
        setSubcategoriesByCategoryId((prev) => ({ ...prev, [categoryId]: res }));
      } catch {
        setSubcategoriesByCategoryId((prev) => ({ ...prev, [categoryId]: [] }));
      } finally {
        setIsSubcategoriesLoadingByCategoryId((prev) => ({ ...prev, [categoryId]: false }));
      }
    },
    [token],
  );

  const refreshAllSubcategories = useCallback(async () => {
    if (!token) return;
    const res = await apiFetch<Record<string, Subcategory[]>>("/categories/subcategories", { token });
    setSubcategoriesByCategoryId(Object.fromEntries(Object.entries(res).map(([id, subs]) => [Number(id), subs])));
  }, [token]);

  const createSubcategory = useCallback(
    async (categoryId: number, name: string) => {
      if (!token) return;
      await apiFetch<Subcategory>(`/categories/${categoryId}/subcategories`, {
        token,
        method: "POST",
        body: JSON.stringify({ name }),
      });
      await refreshSubcategories(categoryId);
    },
    [token, refreshSubcategories],
  );

  const reorderSubcategories = useCallback(
    async (categoryId: number, orderedIds: number[]) => {
      if (!token) return;
      const res = await apiFetch<Subcategory[]>(`/categories/${categoryId}/subcategories/reorder`, {
        token,
        method: "PUT",
        body: JSON.stringify({ ordered_ids: orderedIds }),
      });
      setSubcategoriesByCategoryId((prev) => ({ ...prev, [categoryId]: res }));
    },
    [token],
  );

  useEffect(() => {
    if (!token) {
      setCategories([]);
      setSubcategoriesByCategoryId({});
      setIsSubcategoriesLoadingByCategoryId({});
      return;
    }
    // In parallel: the menus don't need the category list to load first.
    refresh().catch(() => {});
    // Without the menu a section page has nothing to open, so a failed load is tried again rather than left empty
    // until a reload (after the laptop wakes, the first requests can fail while the server replaces dead connections).
    let cancelled = false;
    let timer: number | undefined;
    const loadMenu = (attempt: number) => {
      refreshAllSubcategories().catch(() => {
        if (cancelled || attempt >= MENU_RETRY_MS.length) return;
        timer = window.setTimeout(() => loadMenu(attempt + 1), MENU_RETRY_MS[attempt]);
      });
    };
    loadMenu(0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [token, refresh, refreshAllSubcategories]);

  return (
    <CategoriesContext.Provider
      value={{
        categories,
        subcategoriesByCategoryId,
        isLoading,
        isSubcategoriesLoadingByCategoryId,
        refresh,
        create,
        refreshSubcategories,
        refreshAllSubcategories,
        createSubcategory,
        reorderSubcategories,
      }}
    >
      {children}
    </CategoriesContext.Provider>
  );
}

export function useCategories() {
  const ctx = useContext(CategoriesContext);
  if (!ctx) throw new Error("useCategories must be used within CategoriesProvider");
  return ctx;
}

