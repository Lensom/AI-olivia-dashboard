"use client";

import { useEffect, useRef, useState } from "react";

/** Inline editing and the ⋯ row menu, shared by the Life pages (Plans, Purchases) so they behave the same way. */

// 16px on phones: iOS zooms into a smaller field.
const field = "min-w-0 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-base outline-none focus:border-black/25 sm:text-sm";

/** The ⋯ of a row: shown on hover with a mouse, always on a phone. */
export const rowMenuBtn =
  "flex h-7 w-7 items-center justify-center rounded-md text-base leading-none text-[#8f8676] hover:bg-[#f3efe5] hover:text-[#1f1c17] aria-expanded:bg-[#f3efe5] aria-expanded:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 [@media(hover:none)]:opacity-100";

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
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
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
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((o) => !o)} className={buttonClass}>
        ⋯
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-full z-30 mt-1 min-w-52 overflow-hidden rounded-xl border border-black/10 bg-white py-1 text-left shadow-[0_12px_32px_rgba(18,16,13,0.14)]">
          {shown.map((i) => (
            <button
              key={i.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                i.onClick();
              }}
              className={`block w-full px-3.5 py-2 text-left text-sm ${i.danger ? "text-rose-700 hover:bg-rose-50" : "text-[#3b352d] hover:bg-[#faf8f2]"}`}
            >
              {i.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
