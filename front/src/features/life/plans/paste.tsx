"use client";

/* Pasting a checklist from a phone note, with a preview where lines can be nested or lifted. */

import { useMemo, useState } from "react";
import { checklistCount, parseNote, shiftLine, type Group, type Year } from "@/features/life/plans/types";
import { useT } from "@/lib/i18n";
import { Dialog, field, primary } from "@/features/life/plans/ui";

/** Paste a note copied from the phone: headings become groups, indented lines become sub-goals. */
export function PasteDialog({
  years,
  defaultYear,
  onImport,
  onClose,
}: {
  years: Year[];
  defaultYear: number;
  onImport: (year: number, title: string, groups: Group[], replace: boolean) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [text, setText] = useState("");
  const [yearText, setYearText] = useState("");
  const [replace, setReplace] = useState(false);
  const parsed = useMemo(() => (text.trim() ? parseNote(text) : null), [text]);
  const n = Number(yearText || parsed?.year || defaultYear);
  const validYear = Number.isInteger(n) && n >= 1900 && n <= 2200;
  const existing = validYear ? years.find((y) => y.year === n) : undefined;
  const count = parsed ? checklistCount(parsed.groups) : { done: 0, total: 0 };
  const shift = (id: string, indent: boolean) => {
    const line = parsed?.lineOf[id];
    if (line != null) setText((s) => shiftLine(s, line, indent));
  };

  return (
    <Dialog label={t("Paste from Notes")} onClose={onClose}>
      <p className="text-sm text-muted">
        {t("Copy the note on the phone and paste it here. A line after an empty line with lines under it is a group; ticked lines (✓) come in done. Notes doesn't copy indentation: press → in the preview to put a line under the one above (\"For home\" → its items).")}
      </p>
      <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={"2027\n\nФінанси\n5,000 € - Фінансова подушка\n[x] 11% бюджету\n\nПокупки\nДля себе\n\tЧаси Seiko"} className={`${field} w-full font-mono !text-sm`} aria-label={t("Note text")} />
      <label className="flex items-center gap-2 text-sm text-ink-2">
        {t("Year")}
        <input inputMode="numeric" value={yearText || String(parsed?.year ?? defaultYear)} onChange={(e) => setYearText(e.target.value.trim())} aria-invalid={!validYear} className={`${field} w-24 ${validYear ? "" : "border-rose-400"}`} />
      </label>
      {parsed ? (
        <div className="max-h-56 overflow-y-auto rounded-xl border border-black/5 bg-surface p-3 text-sm">
          <p className="mb-2 text-xs text-subtle">
            {t("{groups} groups, {n} goals, {done} done", { groups: parsed.groups.length, n: count.total, done: count.done })}
            {parsed.title ? ` · ${parsed.title}` : ""}
          </p>
          {parsed.groups.map((g) => (
            <div key={g.id} className="mb-2">
              {g.title ? <p className="font-semibold text-ink">{g.title}</p> : null}
              <ul className="text-ink-2">
                {g.items.map((i, index) => (
                  <li key={i.id}>
                    <PreviewLine done={i.done} text={i.text} shift={index > 0 ? { label: "→", title: t("Make it a sub-goal of the one above"), run: () => shift(i.id, true) } : null} />
                    {i.children.map((c) => (
                      <PreviewLine key={c.id} nested done={c.done} text={c.text} shift={{ label: "←", title: t("Make it a goal of its own"), run: () => shift(c.id, false) }} />
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
      {existing?.groups.length ? (
        <label className="flex items-center gap-2 text-sm text-ink-2">
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          {t("Replace the checklist of {year} (otherwise added after it)", { year: n })}
        </label>
      ) : null}
      <div className="flex items-center gap-2 pt-1">
        <button type="button" onClick={onClose} className="ml-auto rounded-full px-3 py-1.5 text-sm text-muted hover:bg-sunken">
          {t("Cancel")}
        </button>
        <button type="button" disabled={!parsed?.groups.length || !validYear} onClick={() => parsed && onImport(n, parsed.title, parsed.groups, replace)} className={primary}>
          {t("Import")}
        </button>
      </div>
    </Dialog>
  );
}

/** One line of the paste preview, with → or ← to nest it before importing (Notes drops the indentation). */
export function PreviewLine({ text, done, nested, shift }: { text: string; done: boolean; nested?: boolean; shift: { label: string; title: string; run: () => void } | null }) {
  return (
    <span className={`group flex items-start gap-1.5 py-0.5 ${nested ? "pl-6" : ""}`}>
      <span className={`mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border text-[9px] leading-none ${done ? "border-emerald-600 bg-emerald-600 text-on-strong" : "border-black/30"}`}>{done ? "✓" : ""}</span>
      <span className="min-w-0 flex-1">{text}</span>
      {shift ? (
        <button type="button" onClick={shift.run} title={shift.title} aria-label={shift.title} className="shrink-0 rounded px-1.5 text-xs text-subtle hover:bg-black/5 hover:text-ink">
          {shift.label}
        </button>
      ) : null}
    </span>
  );
}
