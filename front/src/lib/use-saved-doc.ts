"use client";

/*
 * A section saved as one document (Tasks, Purchases, Places…): load it once, apply every change on screen right away
 * and save the whole document, putting it back if the save fails. api.ts sends the saves one after another with the
 * version this tab last saw, so the page needs nothing else for conflicts.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, NOT_LOADED } from "@/lib/api";
import { dismissUndo, offerUndo } from "@/lib/undo";
import { useAuth } from "@/state/auth-store";

export const SAVE_FAILED = "Could not save — the change was undone.";

type Options<T, R> = {
  /** The document out of the server's answer, which also carries `updated_at` and sometimes extras. */
  read: (raw: R) => T;
  /** Shown when the first load fails; the English text is the i18n key. */
  loadError: string;
  /**
   * The rest of the answer, for pages that show more than the document (Places' suggestions). A promise it returns
   * is waited for before the page counts as loaded; `alive` turns false once the page is left.
   */
  onLoad?: (raw: R, alive: () => boolean) => void | Promise<unknown>;
};

export function useSavedDoc<T, R = T>(path: string, empty: T, { read, loadError, onLoad }: Options<T, R>) {
  const { token } = useAuth();
  const [doc, setDoc] = useState<T>(empty);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Loaded without an error: only then is the document safe to show as the user's and to save.
  const [ready, setReady] = useState(false);
  const latest = useRef<T>(empty);
  const readyRef = useRef(false);
  // The callbacks are usually written inline: keep the latest ones without reloading the page on every render.
  const hooks = useRef({ read, onLoad, loadError });
  useEffect(() => {
    hooks.current = { read, onLoad, loadError };
  });

  useEffect(() => {
    if (!token) return;
    let alive = true;
    const isAlive = () => alive;
    apiFetch<R>(path, { token })
      .then((raw) => {
        if (!alive) return;
        latest.current = hooks.current.read(raw);
        readyRef.current = true;
        setReady(true);
        setDoc(latest.current);
        return hooks.current.onLoad?.(raw, isAlive);
      })
      .catch(() => alive && setError(hooks.current.loadError))
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, [token, path]);

  /**
   * Applies a change right away and saves the whole document. A change that returns the same object saves nothing.
   * On failure it puts the document back, unless a later change has already replaced it (that one's save carries
   * this change too). Before the document has loaded it changes nothing. Resolves to whether the
   * save went through.
   */
  const edit = useCallback(
    async (change: (prev: T) => T): Promise<boolean> => {
      // Until the document has loaded the page shows an empty one, and saving that would replace the saved one.
      if (!readyRef.current) {
        setError(NOT_LOADED.message);
        return false;
      }
      const prev = latest.current;
      const next = change(prev);
      if (next === prev) return true;
      // An undo still on offer would put back the document from before this change, wiping it: withdraw it.
      dismissUndo(path);
      latest.current = next;
      setDoc(next);
      try {
        await apiFetch(path, { token: token ?? undefined, method: "PUT", body: JSON.stringify(next) });
        setError(null);
        return true;
      } catch {
        if (latest.current === next) {
          latest.current = prev;
          setDoc(prev);
        }
        setError(SAVE_FAILED);
        return false;
      }
    },
    [path, token],
  );

  /**
   * `edit` for a delete (or a move): done right away, with `text` in the "Undo" toast instead of asking first.
   * Undo puts back the document from just before. Any later change withdraws the offer, so an undo never wipes it.
   */
  const editWithUndo = useCallback(
    (change: (prev: T) => T, text: string): Promise<boolean> => {
      const before = latest.current;
      const saving = edit(change); // runs up to its save at once, so `latest` already holds the change
      const after = latest.current;
      if (after === before) return saving;
      const id = offerUndo(path, text, () => {
        if (latest.current === after) void edit(() => before);
      });
      void saving.then((ok) => ok || dismissUndo(path, id));
      return saving;
    },
    [edit, path],
  );

  /** The document as of the last change, for handlers that run before React re-renders. */
  const current = useCallback(() => latest.current, []);

  return { doc, loaded, ready, error, setError, edit, editWithUndo, current };
}
