"use client";

/** Improvements' small pieces: the progress bar, status button, a row, and the inline add and rename fields. */

import { StarIcon } from "@/components/layout/icons";
import { useState } from "react";
import {
  hostOf,
  statusMeta,
  type Group,
  type Item,
  type Section,
} from "@/features/life/improvements/types";
import { useT } from "@/lib/i18n";


export const field = "min-w-0 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-base outline-none focus:border-black/25 sm:text-sm";
export const list = "overflow-hidden rounded-2xl border border-black/5 bg-white/90 shadow-card";
export const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card";
export const chip = (on: boolean) =>
  `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${on ? "border-ink bg-ink text-paper" : "border-black/10 bg-white text-ink-2 hover:bg-surface"}`;
export const smallBtn = "rounded px-1.5 py-0.5 text-xs text-subtle hover:bg-sunken hover:text-ink";

export type Row = { item: Item; group: Group; section: Section };
export type Editing = { item: Item; sectionId: string; groupId: string; isNew: boolean };

/** Done, in progress and not started as one bar. */
export function StackedBar({ done, progress, total, className = "h-2" }: { done: number; progress: number; total: number; className?: string }) {
  const pct = (n: number) => (total ? (n / total) * 100 : 0);
  return (
    <span className={`flex overflow-hidden rounded-full bg-well ${className}`} aria-hidden>
      <span className="h-full bg-emerald-500" style={{ width: `${pct(done)}%` }} />
      <span className="h-full bg-amber-400" style={{ width: `${pct(progress)}%` }} />
    </span>
  );
}

/** The status as a circle: empty not started, half yellow underway, green with a tick achieved. A tap moves it on. */
export function StatusButton({ status, name, onClick, small = false }: { status: Item["status"]; name: string; onClick: () => void; small?: boolean }) {
  const t = useT();
  const meta = statusMeta(status);
  const look =
    status === "done"
      ? "border-emerald-500 bg-emerald-500 text-on-strong"
      : status === "in_progress"
        ? "border-amber-400 bg-[linear-gradient(90deg,#fbbf24_50%,#fff_50%)] text-transparent"
        : "border-black/20 bg-white text-transparent hover:border-black/40";
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${t(meta.label)} · ${t("Tap to move on: not started → in progress → done")}`}
      aria-label={`${name}: ${t(meta.label)}`}
      className={`flex shrink-0 items-center justify-center rounded-full border-2 font-bold leading-none transition-colors motion-reduce:transition-none ${small ? "h-[18px] w-[18px] text-[10px]" : "mt-px h-[22px] w-[22px] text-[12px]"} ${look}`}
    >
      ✓
    </button>
  );
}

/** One habit or goal as a line: status, name with its details after it, then the note and links. Tapping the text edits it. */
export function ItemRow({ row, showGroup, highlighted, onStatus, onFocus, onEdit }: { row: Row; showGroup: boolean; highlighted: boolean; onStatus: () => void; onFocus: () => void; onEdit: () => void }) {
  const t = useT();
  const { item } = row;
  return (
    <li id={`item-${item.id}`} className={`group flex items-start gap-3 px-4 py-2.5 transition-colors motion-reduce:transition-none ${highlighted ? "bg-sky-50 ring-2 ring-inset ring-sky-300" : "hover:bg-surface"}`}>
      <StatusButton status={item.status} name={item.name} onClick={onStatus} />
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onEdit} title={t("Edit")} className="block w-full text-left text-[15px] leading-snug [overflow-wrap:anywhere]">
          <span className={`font-semibold ${item.status === "done" ? "text-positive" : "text-ink"}`}>{item.name}</span>
          {item.details ? <span className="text-subtle"> — {item.details}</span> : null}
        </button>
        {item.note || item.links.length || showGroup ? (
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            {showGroup ? (
              <span className="text-subtle">
                {row.group.emoji} {row.group.title}
              </span>
            ) : null}
            {item.note ? <span className="rounded-md bg-background px-1.5 py-0.5 text-muted [overflow-wrap:anywhere]">{item.note}</span> : null}
            {item.links.map((l) => (
              <a key={l} href={l} target="_blank" rel="noreferrer" className="rounded-full border border-black/10 px-2 py-0.5 text-[11px] text-ink-2 hover:bg-white">
                {hostOf(l)} ↗
              </a>
            ))}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onFocus}
        aria-pressed={item.focus}
        aria-label={item.focus ? t("Remove from focus: {name}", { name: item.name }) : t("Focus on: {name}", { name: item.name })}
        title={item.focus ? t("In focus") : t("Focus on it")}
        className={`shrink-0 text-base leading-none transition motion-reduce:transition-none ${item.focus ? "text-amber-500" : "text-subtle hover:text-amber-400 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 [@media(hover:none)]:opacity-100"}`}
      >
        <StarIcon on={!!item.focus} className="h-4 w-4" />
      </button>
    </li>
  );
}

/** "🍎 Харчування" -> its emoji and title. */
export function splitEmoji(text: string): { emoji: string; title: string } {
  const m = text.trim().match(/^(\p{Extended_Pictographic}[️‍\p{Extended_Pictographic}]*)\s*(.*)$/u);
  return m ? { emoji: m[1], title: m[2] || text.trim() } : { emoji: "", title: text.trim() };
}

/** A title in place: Enter saves, Esc or leaving the field cancels. An empty area or group can be deleted here. */
export function RenameField({ value, label, onSave, onCancel, onDelete }: { value: string; label: string; onSave: (v: string) => void; onCancel: () => void; onDelete?: () => void }) {
  const t = useT();
  const [text, setText] = useState(value);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onSave(text.trim());
      }}
      className="flex min-w-0 flex-1 items-center gap-1.5"
    >
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        maxLength={170}
        aria-label={label}
        className={`${field} min-w-0 flex-1 py-1`}
      />
      <button type="submit" disabled={!text.trim()} className="rounded-full bg-ink px-3 py-1 text-xs font-medium text-paper disabled:opacity-40">
        {t("Save")}
      </button>
      <button type="button" onClick={onCancel} className={smallBtn}>
        {t("Cancel")}
      </button>
      {onDelete ? (
        <button type="button" onClick={onDelete} className="rounded px-1.5 py-0.5 text-xs text-rose-700 hover:bg-rose-50">
          {t("Delete")}
        </button>
      ) : null}
    </form>
  );
}

/** A one-line form: a name, Enter adds it. */
export function AddInline({ placeholder, onAdd }: { placeholder: string; onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onAdd(name.trim());
        setName("");
      }}
      className="flex gap-2"
    >
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={150} placeholder={placeholder} aria-label={placeholder} className="min-w-0 flex-1 rounded-full border border-dashed border-black/15 bg-white/70 px-3.5 py-1.5 text-base outline-none focus:border-black/30 sm:text-xs" />
    </form>
  );
}
