"use client";

/* One place on Must visit: its picture, the card in the grid, and the panel that opens from it. */

import { HomeIcon, inlineIcon, MapPinIcon, PencilIcon } from "@/components/layout/icons";
import { useEffect, useState } from "react";
import { type WikiInfo } from "@/features/life/places/types";
import { useLang, useLocale, useT } from "@/lib/i18n";
import { Row, field } from "@/features/life/places/ui";

/** The picture for a place: your own link first, then Wikipedia's; "" when there's none (yet). */
export const pictureOf = (p: { image?: string; wiki: string }, wiki: Record<string, WikiInfo>) => p.image || wiki[p.wiki]?.image || "";

export function Picture({ src, emoji, className = "" }: { src: string; emoji: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) {
    return (
      <div className={`flex items-center justify-center bg-gradient-to-br from-well to-line text-5xl ${className}`} aria-hidden>
        {emoji || "📍"}
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- Wikipedia pictures, as the posters elsewhere
  return <img src={src} alt="" loading="lazy" onError={() => setFailed(src)} className={`object-cover ${className}`} />;
}

/** "≈ 480 km", rounded the way distances are spoken: to 10 km, to 50 km past a thousand. */
export function useKm() {
  const t = useT();
  const locale = useLocale();
  return (km: number) => t("≈ {km} km", { km: (km < 1000 ? Math.round(km / 10) * 10 : Math.round(km / 50) * 50).toLocaleString(locale) });
}

/** A place: the picture is the card, tap it for details. Still to go to: the circle on it marks it visited (this
 *  year). Been there: a green mark with the year instead, which opens the details to change the year or untick it. */
export function PlaceCard({ row, wiki, km, highlighted, onToggle, onOpen }: { row: Row; wiki: Record<string, WikiInfo>; km: number | null; highlighted: boolean; onToggle: () => void; onOpen: () => void }) {
  const t = useT();
  const [lang] = useLang();
  const kmText = useKm();
  const { place, category } = row;
  const info = wiki[place.wiki];
  // Wikipedia's one-liner in the page's language: the Ukrainian one on the Ukrainian page.
  const blurb = place.note || (lang === "uk" ? info?.uk_description : info?.description);
  const year = place.visited_year ? ` ${place.visited_year}` : "";
  return (
    <article
      id={`place-${place.id}`}
      className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-white shadow-card transition motion-reduce:transition-none ${
        highlighted ? "border-amber-400 ring-4 ring-amber-300/60" : place.visited ? "border-emerald-300" : "border-black/5 hover:border-black/15"
      }`}
    >
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col text-left" aria-label={place.name}>
        <span className="relative block aspect-[4/3] w-full overflow-hidden">
          <Picture src={pictureOf(place, wiki)} emoji={category.emoji} className="h-full w-full transition duration-500 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
          <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-scrim/75 via-scrim/15 to-transparent" />
          <span className="absolute left-2.5 top-2.5 rounded-full bg-white/90 px-2 py-0.5 text-xs shadow-sm" title={category.title}>
            {category.emoji}
            {place.group ? <span className="ml-1 text-[11px] font-medium text-ink-2">{place.group}</span> : null}
          </span>
          <span className="absolute inset-x-0 bottom-0 block p-3 text-on-strong">
            {place.location ? <span className="block text-[11px] font-medium opacity-90"><MapPinIcon className={`${inlineIcon} mr-1`} />{place.location}</span> : null}
            <span className="mt-0.5 line-clamp-2 block text-[15px] font-semibold leading-snug text-shadow-photo">{place.name}</span>
          </span>
        </span>
        {blurb || km != null ? (
          <span className="block space-y-1 px-3 py-2.5">
            {blurb ? <span className="line-clamp-2 block text-xs text-muted">{blurb}</span> : null}
            {km != null ? <span className="block text-[11px] font-medium text-subtle"><HomeIcon className={`${inlineIcon} mr-1`} />{kmText(km)}</span> : null}
          </span>
        ) : null}
      </button>
      {place.visited ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`${place.name}: ${t("Visited")}${year}`}
          title={t("Year of the visit")}
          className="absolute right-2.5 top-2.5 flex h-8 items-center gap-1 rounded-full bg-emerald-500 px-2.5 text-xs font-bold tabular-nums text-on-strong shadow-sm hover:bg-emerald-600"
        >
          ✓{year}
        </button>
      ) : (
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={false}
          aria-label={t("Mark as visited: {name}", { name: place.name })}
          title={t("Mark as visited")}
          className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white/90 bg-scrim/25 text-sm font-bold text-on-strong/0 shadow-sm backdrop-blur-sm transition hover:bg-emerald-500 hover:text-on-strong focus-visible:text-on-strong motion-reduce:transition-none"
        >
          ✓
        </button>
      )}
    </article>
  );
}

/** Years to pick a visit from: this one back to 1990. */
export const visitYears = (now: number) => Array.from({ length: now - 1989 }, (_, i) => now - i);

/** Everything about one place: the big picture, Wikipedia's words, how far it is, and whether (and when) you went. */
export function PlacePanel({
  row,
  wiki,
  km,
  onVisited,
  onEdit,
  onClose,
}: {
  row: Row;
  wiki: Record<string, WikiInfo>;
  km: number | null;
  onVisited: (visited: boolean, year: number | null) => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const [lang] = useLang();
  const kmText = useKm();
  const [thisYear] = useState(() => new Date().getFullYear());
  const { place, category } = row;
  const info = wiki[place.wiki];
  const blurb = lang === "uk" ? info?.uk_description || info?.description : info?.description;
  const article = lang === "uk" ? info?.uk_url || info?.url : info?.url;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-scrim/40 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={place.name} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="relative aspect-[16/9] overflow-hidden">
          <Picture src={pictureOf(place, wiki)} emoji={category.emoji} className="h-full w-full" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-scrim/70 via-transparent to-transparent" />
          <button type="button" onClick={onClose} aria-label={t("Close")} className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-sm text-ink-2 shadow hover:bg-white">
            ✕
          </button>
          <div className="absolute inset-x-0 bottom-0 p-4 text-on-strong">
            <p className="text-xs opacity-90">
              {category.emoji} {category.title}
              {place.group ? ` · ${place.group}` : ""}
            </p>
            <h2 className="mt-0.5 text-xl font-semibold leading-snug text-shadow-photo">{place.name}</h2>
          </div>
        </div>
        <div className="space-y-4 p-5">
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            {place.location ? <span><MapPinIcon className={`${inlineIcon} mr-1`} />{place.location}</span> : null}
            {km != null ? <span><HomeIcon className={`${inlineIcon} mr-1`} />{t("{km} from home", { km: kmText(km) })}</span> : null}
          </p>
          {blurb ? <p className="text-sm text-ink-2 first-letter:uppercase">{blurb}</p> : null}
          {place.note ? <p className="rounded-lg bg-surface px-3 py-2 text-sm text-muted">{place.note}</p> : null}

          <div className={`flex flex-wrap items-center gap-2 rounded-xl p-3 ${place.visited ? "bg-emerald-50" : "bg-surface"}`}>
            <button
              type="button"
              onClick={() => onVisited(!place.visited, place.visited ? null : thisYear)}
              aria-pressed={place.visited}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${place.visited ? "bg-emerald-600 text-on-strong hover:bg-emerald-700" : "bg-ink text-paper hover:bg-black"}`}
            >
              {place.visited ? `✓ ${t("Visited")}` : t("Mark as visited")}
            </button>
            {place.visited ? (
              <label className="ml-auto flex items-center gap-2 text-sm text-ink-2">
                {t("Year of the visit")}
                <select value={place.visited_year ?? ""} onChange={(e) => onVisited(true, e.target.value ? Number(e.target.value) : null)} className={field}>
                  <option value="">—</option>
                  {visitYears(thisYear).map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {article ? (
              <a href={article} target="_blank" rel="noreferrer" className="rounded-full border border-black/10 px-3 py-1.5 text-sm text-ink-2 hover:bg-surface">
                {t("Wikipedia")} ↗
              </a>
            ) : null}
            <button type="button" onClick={onEdit} className="ml-auto rounded-full px-3 py-1.5 text-sm text-muted hover:bg-sunken hover:text-ink">
              <PencilIcon className={`${inlineIcon} mr-1`} />{t("Edit")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
