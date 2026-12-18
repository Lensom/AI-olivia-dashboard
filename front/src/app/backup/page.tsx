"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { apiFetch, type ApiError } from "@/lib/api";
import { useLocale, useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";
import { SkeletonRows } from "@/components/skeleton";

/** Backup (back/app/backup/router.py): all your data as a file, and earlier versions of each section to go back to. */

type Entry = { id: number; doc: string; name: string; saved_at: string | null; size: number };
type Restored = { doc: string; name: string; updated_at: string };

const card = "rounded-2xl border border-black/5 bg-white/90 p-5 shadow-card";
const btn = "rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-sm font-medium text-ink-2 hover:bg-surface disabled:opacity-50";
const SHOWN = 5;

function BackupPage() {
  const t = useT();
  const locale = useLocale();
  const { token } = useAuth();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());

  const when = useCallback(
    (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"),
    [locale],
  );

  const load = useCallback(
    (tok: string) =>
      apiFetch<Entry[]>("/backup/history", { token: tok })
        .then(setEntries)
        .catch(() => setError(t("Couldn’t load the earlier versions."))),
    [t],
  );

  useEffect(() => {
    if (token) void load(token);
  }, [token, load]);

  const sections = useMemo(() => {
    const by = new Map<string, Entry[]>();
    for (const e of entries ?? []) by.set(e.name, [...(by.get(e.name) ?? []), e]);
    return [...by.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [entries]);

  async function download() {
    if (!token) return;
    setBusy("export");
    setError(null);
    try {
      const data = await apiFetch<unknown>("/backup/export", { token });
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `olivia-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError(t("Couldn’t make the file — try again."));
    } finally {
      setBusy(null);
    }
  }

  async function restore(e: Entry) {
    if (!token) return;
    setBusy(String(e.id));
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<Restored>(`/backup/history/${e.id}/restore`, { token, method: "POST" });
      setNotice(t("{name} is back as it was on {date}. What it replaced is kept at the top of its list.", { name: t(res.name), date: when(e.saved_at) }));
      await load(token);
    } catch (err) {
      setError((err as ApiError).status === 404 ? t("That version is no longer kept.") : t("Couldn’t restore — try again."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-3xl font-semibold text-ink">{t("Backup")}</h1>
        <p className="mt-1 text-sm text-muted">{t("Your data as a file, and earlier versions of each section to go back to.")}</p>
      </div>

      <section className={card}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1 basis-64">
            <h2 className="text-base font-semibold text-ink">{t("Download everything")}</h2>
            <p className="mt-1 text-sm text-muted">{t("Every section you saved, as one JSON file to keep somewhere safe.")}</p>
          </div>
          <button type="button" onClick={() => void download()} disabled={busy !== null} className={btn}>
            {busy === "export" ? t("Preparing…") : t("Download")}
          </button>
        </div>
      </section>

      <section className={card}>
        <h2 className="text-base font-semibold text-ink">{t("Earlier versions")}</h2>
        <p className="mt-1 text-sm text-muted">
          {t("Before a save replaces a section, the version it replaces is kept: at most one every 10 minutes, the last 30 per section. Restoring keeps the current one too, so it can be undone.")}
        </p>
        {notice ? <p className="mt-3 rounded-xl bg-sunken px-3 py-2 text-sm text-ink-2">{notice}</p> : null}
        {error ? <p className="mt-3 text-sm text-rose-700">{error}</p> : null}
        {entries === null ? (
          error ? null : <SkeletonRows rows={4} className="mt-4" />
        ) : sections.length === 0 ? (
          <p className="mt-4 text-sm text-subtle">{t("Nothing kept yet: versions appear here after your next saves.")}</p>
        ) : (
          <div className="mt-4 divide-y divide-black/5">
            {sections.map(([name, list]) => {
              const all = open.has(name);
              return (
                <div key={name} className="py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-sm font-semibold text-ink">{t(name)}</h3>
                    <span className="text-xs text-subtle">{t("{n} versions", { n: list.length })}</span>
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    {(all ? list : list.slice(0, SHOWN)).map((e) => (
                      <li key={e.id} className="flex items-center gap-3 text-sm">
                        <span className="min-w-0 flex-1 text-ink-2">{when(e.saved_at)}</span>
                        <span className="text-xs tabular-nums text-subtle">{Math.max(1, Math.round(e.size / 1024))} KB</span>
                        <button type="button" onClick={() => void restore(e)} disabled={busy !== null} className="text-sm font-medium text-accent hover:underline disabled:opacity-50">
                          {busy === String(e.id) ? t("Restoring…") : t("Restore")}
                        </button>
                      </li>
                    ))}
                  </ul>
                  {list.length > SHOWN ? (
                    <button
                      type="button"
                      onClick={() => setOpen((s) => (s.has(name) ? new Set([...s].filter((x) => x !== name)) : new Set([...s, name])))}
                      className="mt-1.5 text-xs font-medium text-muted hover:text-ink"
                    >
                      {all ? t("Show fewer") : t("Show all {n}", { n: list.length })}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default function BackupRoutePage() {
  return (
    <RequireAuth>
      <BackupPage />
    </RequireAuth>
  );
}
