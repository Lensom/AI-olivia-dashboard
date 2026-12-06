"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { errorText } from "@/features/cinema/title-dialog";
import { Poster, Tags } from "@/features/cinema/ui";
import { CollapseToggle, useCardOpen } from "@/features/investing/dashboard/widgets";
import { investingPrimarySaveActive, investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { LIBRARY_KINDS, libraryKindMeta } from "@/features/library/nav";
import type { LibraryItem, LibraryKind } from "@/features/library/types";
import { ReadersRating } from "@/features/library/ui";
import { useT } from "@/lib/i18n";
import { useLibrary } from "@/state/library-store";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";
const select = "rounded-full border border-black/10 bg-white px-3 py-1 text-xs text-ink-2";

/** Max pages. A book without a page count fits only "Any length": we can't tell whether it's short. */
const LENGTHS = [
  { value: 0, label: "Any length" },
  { value: 200, label: "Up to 200 pages" },
  { value: 350, label: "Up to 350 pages" },
  { value: 500, label: "Up to 500 pages" },
];

/** Books readers rate higher and the ones you ticked come up more often, but anything on the list can. */
function weight(t: LibraryItem): number {
  return Math.max(1, (t.source_rating ?? 3.6) * 2 - 4) ** 2 * (t.recommended ? 1.5 : 1);
}

function pickOne(pool: LibraryItem[], skip: string | null): LibraryItem | null {
  const options = pool.length > 1 ? pool.filter((t) => t.id !== skip) : pool;
  const total = options.reduce((s, t) => s + weight(t), 0);
  let r = Math.random() * total;
  for (const t of options) {
    r -= weight(t);
    if (r <= 0) return t;
  }
  return options[0] ?? null;
}

/** "What to read next": a weighted random pick from Want to read, by type, length and genre. */
export function WhatToRead() {
  const [open, setOpen] = useCardOpen("library-what-to-read");
  const t = useT();
  const { items, update } = useLibrary();
  const [kind, setKind] = useState<LibraryKind | "all">("all");
  const [maxPages, setMaxPages] = useState(0);
  const [genre, setGenre] = useState("");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const candidates = useMemo(() => items.filter((x) => x.status === "planned"), [items]);
  const kinds = LIBRARY_KINDS.filter((k) => candidates.some((x) => x.kind === k.kind));
  const genres = useMemo(() => [...new Set(candidates.flatMap((x) => x.genres))].sort((a, b) => a.localeCompare(b)), [candidates]);

  const pool = useMemo(
    () =>
      candidates.filter(
        (x) => (kind === "all" || x.kind === kind) && (!genre || x.genres.includes(genre)) && (!maxPages || (x.pages != null && x.pages <= maxPages)),
      ),
    [candidates, kind, genre, maxPages],
  );

  const picked = items.find((x) => x.id === pickedId) ?? null;

  async function start(x: LibraryItem) {
    setError(null);
    try {
      await update((list) => list.map((y) => (y.id === x.id ? { ...y, status: "reading" } : y)));
    } catch (e) {
      setError(t(errorText(e, "Could not save.")));
    }
  }

  if (!candidates.length) return null;

  return (
    <section className={card} aria-labelledby="what-to-read-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="what-to-read-title" className="text-sm font-semibold text-ink">
            <CollapseToggle open={open} onToggle={() => setOpen(!open)}>{t("What to read next")}</CollapseToggle>
          </h2>
          {open ? <p className="text-xs text-muted">{t("A pick from Want to read; books readers rate higher come up more often.")}</p> : null}
        </div>
        {open ? (
          <div className="flex flex-wrap items-center gap-2">
            {kinds.length > 1 ? (
              <select value={kind} onChange={(e) => setKind(e.target.value as LibraryKind | "all")} className={select} aria-label={t("Type")}>
                <option value="all">{t("Any type")}</option>
                {kinds.map((k) => (
                  <option key={k.kind} value={k.kind}>
                    {t(k.label)}
                  </option>
                ))}
              </select>
            ) : null}
            <select value={maxPages} onChange={(e) => setMaxPages(Number(e.target.value))} className={select} aria-label={t("Length")}>
              {LENGTHS.map((x) => (
                <option key={x.value} value={x.value}>
                  {t(x.label)}
                </option>
              ))}
            </select>
            {genres.length ? (
              <select value={genre} onChange={(e) => setGenre(e.target.value)} className={select} aria-label={t("Genre")}>
                <option value="">{t("All genres")}</option>
                {genres.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            ) : null}
            <button type="button" onClick={() => setPickedId(pickOne(pool, pickedId)?.id ?? null)} disabled={!pool.length} className={investingPrimarySaveActive}>
              {picked ? t("Another one") : t("Pick for me")}
            </button>
          </div>
        ) : null}
      </div>
      {open ? (
        !pool.length ? (
          <p className="mt-3 text-xs text-subtle">{t("Nothing on your list fits these filters.")}</p>
        ) : picked ? (
          <div className="mt-4 flex gap-4">
            <Poster src={picked.cover} title={picked.title} className="aspect-[2/3] w-24 shrink-0 text-xl sm:w-28" />
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold text-ink">
                {picked.title} {picked.year ? <span className="font-normal text-subtle">({picked.year})</span> : null}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                {picked.authors.length ? <span>{picked.authors.join(", ")}</span> : null}
                {picked.pages ? <span>· {t("{n} pages", { n: picked.pages })}</span> : null}
                {picked.source_rating != null ? (
                  <span>
                    · <ReadersRating rating={picked.source_rating} votes={picked.source_votes} />
                  </span>
                ) : null}
              </p>
              <div className="mt-1.5">
                <Tags items={picked.genres} max={4} />
              </div>
              {picked.description ? <p className="mt-2 line-clamp-3 max-w-3xl text-xs leading-relaxed text-ink-2">{picked.description}</p> : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {picked.status === "planned" ? (
                  <button type="button" onClick={() => void start(picked)} className={investingToolbarBtn}>
                    {t("Start reading")}
                  </button>
                ) : null}
                <Link href={`/library/${libraryKindMeta(picked.kind).slug}`} className={investingToolbarBtn}>
                  {t("Open {page}", { page: t(libraryKindMeta(picked.kind).label) })}
                </Link>
              </div>
              {error ? <p className="mt-2 text-xs text-rose-700">{error}</p> : null}
            </div>
          </div>
        ) : (
          <p className="mt-3 text-xs text-subtle">{t("{n} books to choose from.", { n: pool.length })}</p>
        )
      ) : null}
    </section>
  );
}
