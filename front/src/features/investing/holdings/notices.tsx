"use client";

import type { InvestingHoldingsImportSummary } from "@/state/investing-store";
import { useT } from "@/lib/i18n";

export type ImportResult =
  | { ok: true; source: "file" | "freedom24"; summary: InvestingHoldingsImportSummary }
  | { ok: false; source: "file" | "freedom24"; message: string };

/** What an import or a Freedom24 sync changed in the table (unsaved until Save), or why it failed. */
export function ImportResultNotice({ importResult, onDismiss }: { importResult: ImportResult; onDismiss: () => void }) {
  const tr = useT();
  return (
    <div
      className={[
        "flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
        importResult.ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-900"
          : "border-rose-200 bg-rose-50 text-rose-900",
      ].join(" ")}
    >
      {importResult.ok ? (
        <div className="grid gap-0.5">
          <p className="font-medium">
            {tr(
              importResult.source === "freedom24"
                ? "Synced from Freedom24: {updated} updated, {added} added. Your targets and industries are kept. Review and press Save to store in the database."
                : "Imported: {updated} updated, {added} added. Review and press Save to store in the database.",
              { updated: importResult.summary.updated.length, added: importResult.summary.added.length },
            )}
          </p>
          {importResult.summary.added.length > 0 ? (
            <p>
              {tr("New: {list} — use Autofill names & industry, then set targets.", { list: importResult.summary.added.join(", ") })}
            </p>
          ) : null}
          {importResult.summary.notInFile.length > 0 ? (
            <p>
              {tr(importResult.source === "freedom24" ? "Not at Freedom24 (kept, delete if sold): {list}" : "Not in file (kept, delete if sold): {list}", {
                list: importResult.summary.notInFile.join(", "),
              })}
            </p>
          ) : null}
          {importResult.summary.skipped.length > 0 ? (
            <p>
              {tr(importResult.source === "freedom24" ? "Skipped (not in USD): {list}" : "Skipped (missing Qty or Entry Price): {list}", {
                list: importResult.summary.skipped.join(", "),
              })}
            </p>
          ) : null}
        </div>
      ) : (
        <p>{tr(importResult.source === "freedom24" ? "Freedom24 sync failed: {v}" : "Import failed: {v}", { v: tr(importResult.message) })}</p>
      )}
      <button type="button" onClick={onDismiss} className="text-xs opacity-70 hover:opacity-100">
        {tr("Dismiss")}
      </button>
    </div>
  );
}
