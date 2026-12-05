"use client";

/* Ideas for places to go: Gemini's suggestions from what you saved, each one added in a click. */

import { ChevronIcon } from "@/components/layout/icons";
import { type PlaceCategory, type Suggestion, type WikiInfo } from "@/features/life/places/types";
import { useLocale, useT } from "@/lib/i18n";
import { Picture, pictureOf } from "@/features/life/places/cards";

export type IdeasState = { fromAi: boolean; at: string | null; busy: boolean; error: string | null };

/** Ideas to add, folded into one line until opened: they're for now and then, the list is what you come for. */
export function Suggestions({
  items,
  categories,
  wiki,
  ideas,
  open,
  onOpen,
  onAdd,
  onDismiss,
  onAskAi,
}: {
  items: Suggestion[];
  categories: PlaceCategory[];
  wiki: Record<string, WikiInfo>;
  ideas: IdeasState;
  open: boolean;
  onOpen: (open: boolean) => void;
  onAdd: (s: Suggestion) => void;
  onDismiss: (s: Suggestion) => void;
  onAskAi: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  return (
    <section aria-label={t("Maybe add to the list")} className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" onClick={() => onOpen(!open)} aria-expanded={open} className="flex items-center gap-2 rounded-lg py-0.5 text-sm font-semibold text-ink">
          <span className={`text-[10px] text-subtle transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`} aria-hidden>
            <ChevronIcon className="h-3 w-3" />
          </span>
          {t("Maybe add to the list")}
          <span className="rounded-full bg-black/5 px-2 py-px text-xs font-medium tabular-nums text-muted">{items.length}</span>
        </button>
        {open && ideas.fromAi && ideas.at ? (
          <span className="text-xs text-subtle">
            {t("Picked by AI for your list · {date}", { date: new Date(ideas.at).toLocaleDateString(locale, { day: "numeric", month: "short" }) })}
          </span>
        ) : null}
        {open ? (
          <button
            type="button"
            onClick={onAskAi}
            disabled={ideas.busy}
            className="ml-auto rounded-full border border-black/10 bg-white px-3 py-1 text-xs font-medium text-ink-2 hover:bg-surface disabled:opacity-60"
          >
            {ideas.busy ? t("AI is thinking…") : ideas.fromAi ? `✨ ${t("New ideas from AI")}` : `✨ ${t("Ideas from AI for my list")}`}
          </button>
        ) : null}
      </div>
      {open && ideas.error ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800" role="alert">
          {t(ideas.error)}
        </p>
      ) : null}
      {open && !items.length ? <p className="text-xs text-subtle">{t("No ideas left: ask AI for new ones.")}</p> : null}
      {open ? (
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          {items.map((s) => {
            const emoji = categories.find((c) => c.id === s.category)?.emoji ?? "📍";
            return (
              <div key={s.id} className="relative w-48 shrink-0 snap-start overflow-hidden rounded-xl border border-dashed border-black/15 bg-white/80">
                <Picture src={pictureOf(s, wiki)} emoji={emoji} className="h-24 w-full opacity-90" />
                <button
                  type="button"
                  onClick={() => onDismiss(s)}
                  aria-label={t("Not interested: {name}", { name: s.name })}
                  title={t("Not interested")}
                  className="absolute right-1.5 top-1.5 rounded-full bg-white/90 px-1.5 text-xs text-muted shadow-sm hover:text-ink"
                >
                  ✕
                </button>
                <div className="space-y-1 p-2.5">
                  <p className="text-[11px] text-subtle">
                    {emoji} {s.location}
                  </p>
                  <p className="line-clamp-2 min-h-[2.5em] text-xs font-semibold leading-snug text-ink">{s.name}</p>
                  {s.reason ? (
                    <p className="line-clamp-3 text-[11px] leading-snug text-muted" title={s.reason}>
                      {s.reason}
                    </p>
                  ) : null}
                  <button type="button" onClick={() => onAdd(s)} className="w-full rounded-full bg-ink py-1 text-xs font-medium text-paper hover:bg-black">
                    + {t("Add to plans")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
