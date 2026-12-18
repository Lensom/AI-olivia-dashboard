"use client";

import { useEffect, useRef, useState } from "react";
import { focusFirstItem, onMenuKeys } from "@/lib/menu-keys";

/** Inline editing and the ⋯ row menu, shared by the Life pages (Plans, Purchases) so they behave the same way. */

// 16px on phones: iOS zooms into a smaller field.
const field = "min-w-0 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-base outline-none focus:border-black/25 sm:text-sm";

/** The ⋯ of a row: shown on hover with a mouse, always on a phone. */
export const rowMenuBtn =
  "flex h-7 w-7 items-center justify-center rounded-md text-base leading-none text-subtle hover:bg-sunken hover:text-ink aria-expanded:bg-sunken aria-expanded:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 [@media(hover:none)]:opacity-100";

/** A text turned into a field in place: Enter or leaving the field saves, Esc cancels. Empty text isn't saved,
 *  unless `allowEmpty`; an unchanged one isn't either, unless `fresh` (a new year offered with a suggested number). */
export function InlineEdit({
  value,
  label,
  onSave,
  onClose,
  placeholder,
  max = 500,
  multiline = false,
  allowEmpty = false,
  fresh = false,
  inputMode,
  className = "",
}: {
  value: string;
  label: string;
  onSave: (v: string) => void;
  onClose: () => void;
  placeholder?: string;
  max?: number;
  multiline?: boolean;
  allowEmpty?: boolean;
  fresh?: boolean;
  inputMode?: "numeric";
  className?: string;
}) {
  const [text, setText] = useState(value);
  const finished = useRef(false);
  const finish = (save: boolean) => {
    if (finished.current) return;
    finished.current = true;
    const v = text.trim().slice(0, max);
    if (save && (v || allowEmpty) && (fresh || v !== value.trim())) onSave(v);
    onClose();
  };
  const props = {
    autoFocus: true,
    value: text,
    placeholder,
    "aria-label": label,
    maxLength: max,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setText(e.target.value),
    // A field offered with a suggestion (a new year) is only taken on Enter: clicking away must not create anything.
    onBlur: () => finish(!fresh),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      } else if (e.key === "Enter" && !(multiline && e.shiftKey)) {
        e.preventDefault();
        finish(true);
      }
    },
    className: `${field} w-full ${className}`,
  };
  return multiline ? <textarea rows={2} {...props} /> : <input inputMode={inputMode} {...props} />;
}

export type MenuItem = { label: string; onClick: () => void; danger?: boolean; hidden?: boolean };

/** A ⋯ button with a short list of actions; closes on a choice, a click elsewhere or Esc. */
export function Menu({ items, label, buttonClass = rowMenuBtn }: { items: MenuItem[]; label: string; buttonClass?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    focusFirstItem(menu.current);
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    // Esc gives focus back to ⋯, so the keyboard isn't left at the top of the page.
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const shown = items.filter((i) => !i.hidden);
  return (
    <div ref={box} className="relative shrink-0">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={buttonClass}
      >
        ⋯
      </button>
      {open ? (
        <div
          ref={menu}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeys}
          onBlur={(e) => !box.current?.contains(e.relatedTarget as Node) && setOpen(false)}
          className="absolute right-0 top-full z-30 mt-1 min-w-52 overflow-hidden rounded-xl border border-black/10 bg-white py-1 text-left shadow-overlay">
          {shown.map((i) => (
            <button
              key={i.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                i.onClick();
              }}
              className={`block w-full px-3.5 py-2 text-left text-sm ${i.danger ? "text-rose-700 hover:bg-rose-50" : "text-ink-2 hover:bg-surface"}`}
            >
              {i.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
