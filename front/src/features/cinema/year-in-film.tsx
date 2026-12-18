"use client";

import { inlineIcon, PinIcon } from "@/components/layout/icons";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CINEMA_KINDS, cinemaKindMeta } from "@/features/cinema/nav";
import { errorText } from "@/features/cinema/title-dialog";
import { isSeries, watchedMinutes, type CinemaTitle, type CinemaYear } from "@/features/cinema/types";
import { investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { Poster, ScoreBadge } from "@/features/cinema/ui";
import { useLocale, useT } from "@/lib/i18n";
import { useCinema } from "@/state/cinema-store";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";
const label = "text-[11px] font-semibold text-subtle";

const watchedIn = (items: CinemaTitle[], year: number) => items.filter((t) => t.view_year === year && (t.status === "watched" || t.status === "watching"));

/** A fixed year's own titles (they count for it even if a rewatch moved them on); otherwise your list as it is now. */
const titlesOf = (items: CinemaTitle[], fixed: Record<string, CinemaYear>, year: number) =>
  fixed[String(year)] ? fixed[String(year)].items.map((t) => ({ ...t, view_year: year })) : items;

/**
 * Films you saw in the cinema in a year: a cinema shows a film when it comes out, so this goes by its release year, not
 * the year you last watched it (a 2016 film seen in the cinema then and again at home in 2026 counts for 2016).
 */
function cinemaIn(items: CinemaTitle[], fixed: Record<string, CinemaYear>, year: number): CinemaTitle[] {
  const all = new Map<string, CinemaTitle>();
  for (const t of [...Object.values(fixed).flatMap((y) => y.items), ...items]) all.set(t.id, t);
  return [...all.values()].filter((t) => t.in_cinema && t.year === year && (t.status === "watched" || t.status === "watching"));
}

const byScore = (a: CinemaTitle, b: CinemaTitle) => (b.score ?? -1) - (a.score ?? -1) || (b.imdb_rating ?? -1) - (a.imdb_rating ?? -1) || a.title.localeCompare(b.title);

type Group = { name: string; n: number; avg: number | null };

/** The most-watched names in a list (genres, directors), with your average score; ties go to the better-liked. */
function favourite(list: CinemaTitle[], pick: (t: CinemaTitle) => string[], min: number): Group | null {
  const groups = new Map<string, CinemaTitle[]>();
  for (const t of list) for (const name of new Set(pick(t))) groups.set(name, [...(groups.get(name) ?? []), t]);
  const ranked = [...groups]
    .filter(([, g]) => g.length >= min)
    .map(([name, g]): Group => {
      const scored = g.filter((t) => t.score != null);
      return { name, n: g.length, avg: scored.length ? scored.reduce((s, t) => s + (t.score ?? 0), 0) / scored.length : null };
    })
    .sort((a, b) => b.n - a.n || (b.avg ?? 0) - (a.avg ?? 0));
  return ranked[0] ?? null;
}

/** Your year in film: what you watched in a year (by the year you watched it), its best, its surprises and its hours. */
function summarize(items: CinemaTitle[], year: number) {
  const list = watchedIn(items, year);
  const scored = list.filter((t) => t.score != null);
  const vsImdb = list.filter((t) => t.score != null && t.imdb_rating != null);
  const diff = (t: CinemaTitle) => (t.score ?? 0) - (t.imdb_rating ?? 0);
  // Liked far more than the crowd: your discovery of the year. Liked far less: the letdown.
  const discovery = [...vsImdb].filter((t) => (t.score ?? 0) >= 8 && diff(t) > 0).sort((a, b) => diff(b) - diff(a))[0] ?? null;
  const letdown = [...vsImdb].filter((t) => diff(t) <= -1.5).sort((a, b) => diff(a) - diff(b))[0] ?? null;
  return {
    list,
    count: list.length,
    byKind: CINEMA_KINDS.map((k) => ({ kind: k, n: list.filter((t) => t.kind === k.kind).length })).filter((x) => x.n),
    minutes: list.reduce((s, t) => s + watchedMinutes(t), 0),
    hasSeries: list.some((t) => isSeries(t.kind)),
    avg: scored.length ? scored.reduce((s, t) => s + (t.score ?? 0), 0) / scored.length : null,
    top: [...scored].sort(byScore).slice(0, 5),
    discovery,
    letdown,
    genre: favourite(list, (t) => t.genres, 2),
    director: favourite(list.filter((t) => !isSeries(t.kind)), (t) => t.directors, 2),
    wall: [...list].filter((t) => t.poster).sort(byScore),
  };
}

function Pick({ t, caption, note }: { t: CinemaTitle; caption: string; note: string }) {
  return (
    <Link href={`/cinematography/${cinemaKindMeta(t.kind).slug}`} className={`${card} flex gap-3 transition hover:bg-white`}>
      <Poster src={t.poster} title={t.title} className="aspect-[2/3] w-16 shrink-0 text-sm" />
      <div className="min-w-0">
        <p className={label}>{caption}</p>
        <p className="mt-1 font-semibold text-ink">{t.title}</p>
        <p className="mt-0.5 text-xs text-muted">{note}</p>
      </div>
    </Link>
  );
}

/**
 * The years you have titles in, newest first, without the ones you hid; the hidden ones separately, so they can be
 * shown again. A fixed year counts even if every title has since moved on.
 */
export function useCinemaYears() {
  const { items, years: fixed, hiddenYears } = useCinema();
  const allYears = useMemo(
    () =>
      [
        ...new Set([
          ...items.filter((x) => x.view_year && (x.status === "watched" || x.status === "watching")).map((x) => x.view_year!),
          ...Object.keys(fixed).map(Number),
        ]),
      ].sort((a, b) => b - a),
    [items, fixed],
  );
  const years = useMemo(() => allYears.filter((y) => !hiddenYears.includes(y)), [allYears, hiddenYears]);
  const hidden = useMemo(() => allYears.filter((y) => hiddenYears.includes(y)), [allYears, hiddenYears]);
  return { years, hidden, fixed };
}

/** "Hidden years: 2009, 2011", each one a button that shows it again. */
export function HiddenYears() {
  const t = useT();
  const { hiddenYears, setHiddenYears } = useCinema();
  const { hidden } = useCinemaYears();
  if (!hidden.length) return null;
  return (
    <p className="text-xs text-subtle">
      {t("Hidden years:")}{" "}
      {hidden.map((y, i) => (
        <span key={y}>
          {i ? ", " : ""}
          <button type="button" onClick={() => void setHiddenYears(hiddenYears.filter((x) => x !== y)).catch(() => {})} className="underline decoration-black/20 underline-offset-2 hover:text-ink" title={t("Show again")}>
            {y}
          </button>
        </span>
      ))}
    </p>
  );
}

/** One year in film: fix or hide it, then its summary, its best, its surprises and every poster. The Stats tab picks the year. */
export function YearInFilm({ year }: { year: number }) {
  const t = useT();
  const locale = useLocale();
  const { items, years: fixed, fixYear, unfixYear, hiddenYears, setHiddenYears } = useCinema();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const s = useMemo(() => summarize(titlesOf(items, fixed, year), year), [items, fixed, year]);
  const before = useMemo(() => summarize(titlesOf(items, fixed, year - 1), year - 1).count, [items, fixed, year]);
  const fixedYear = fixed[String(year)];
  const cinema = useMemo(() => cinemaIn(items, fixed, year), [items, fixed, year]);

  async function act(run: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await run();
    } catch (e) {
      setError(t(errorText(e, "Could not save.")));
    } finally {
      setBusy(false);
    }
  }

  const hours = Math.round(s.minutes / 60);
  const fixedOn = fixedYear ? new Date(`${fixedYear.taken_at}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";
  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-ink p-5 text-paper sm:p-7">
        <p className="text-xs font-medium text-paper/60">{t("Your {year} in film", { year })}</p>
        <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <p className="text-3xl font-semibold tabular-nums sm:text-4xl">{s.count}</p>
            <p className="text-xs text-paper/60">
              {t("titles watched")}
              {before ? ` · ${s.count >= before ? "+" : ""}${s.count - before} ${t("vs {year}", { year: year - 1 })}` : ""}
            </p>
          </div>
          <div>
            <p className="text-3xl font-semibold tabular-nums sm:text-4xl">{hours ? `${s.hasSeries ? "~" : ""}${hours.toLocaleString(locale)}` : "—"}</p>
            <p className="text-xs text-paper/60">{t("hours")}{s.hasSeries ? ` · ${t("series counted by the seasons you've seen")}` : ""}</p>
          </div>
          <div>
            <p className="text-3xl font-semibold tabular-nums sm:text-4xl">{s.avg != null ? s.avg.toFixed(1) : "—"}</p>
            <p className="text-xs text-paper/60">{t("your average score")}</p>
          </div>
          <div>
            <p className="text-3xl font-semibold tabular-nums sm:text-4xl" title={cinema.map((x) => x.title).join(", ")}>
              {cinema.length}
            </p>
            <p className="text-xs text-paper/60">{t("in the cinema")}</p>
          </div>
        </div>
        <p className="mt-4 text-xs text-paper/60">{s.byKind.map((x) => `${t(x.kind.count, { n: x.n })}`).join(" · ")}</p>
        {cinema.length ? <p className="mt-1 text-xs text-paper/60">{t("In the cinema: {titles}", { titles: cinema.map((x) => x.title).join(", ") })}</p> : null}
      </section>

      {s.top.length ? (
        <section className={card}>
          <h2 className="text-sm font-semibold text-ink">{t("Best of {year}", { year })}</h2>
          <ol className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
            {s.top.map((x, i) => (
              <li key={x.id} className="min-w-0">
                <Link href={`/cinematography/${cinemaKindMeta(x.kind).slug}`} className="group block">
                  <span className="relative block">
                    <Poster src={x.poster} title={x.title} className="aspect-[2/3] w-full text-lg transition group-hover:-translate-y-0.5" />
                    <span className="absolute left-1.5 top-1.5 rounded-full bg-ink px-1.5 text-[11px] font-semibold text-on-strong">#{i + 1}</span>
                    <span className="absolute right-1 top-1">
                      <ScoreBadge score={x.score} />
                    </span>
                  </span>
                  <span className="mt-1 block truncate text-xs font-medium text-ink">{x.title}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2">
        {s.discovery ? (
          <Pick
            t={s.discovery}
            caption={t("Discovery of the year")}
            note={t("You gave it {mine}, IMDb has {imdb}: you liked it more than most.", { mine: s.discovery.score ?? "", imdb: s.discovery.imdb_rating?.toFixed(1) ?? "" })}
          />
        ) : null}
        {s.letdown ? (
          <Pick
            t={s.letdown}
            caption={t("Letdown of the year")}
            note={t("You gave it {mine}, IMDb has {imdb}.", { mine: s.letdown.score ?? "", imdb: s.letdown.imdb_rating?.toFixed(1) ?? "" })}
          />
        ) : null}
        {s.genre ? (
          <div className={card}>
            <p className={label}>{t("Genre of the year")}</p>
            <p className="mt-1 font-semibold text-ink">{s.genre.name}</p>
            <p className="mt-0.5 text-xs text-muted">
              {t("{n} titles", { n: s.genre.n })}
              {s.genre.avg != null ? ` · ${t("avg {v}", { v: s.genre.avg.toFixed(1) })}` : ""}
            </p>
          </div>
        ) : null}
        {s.director ? (
          <div className={card}>
            <p className={label}>{t("Director of the year")}</p>
            <p className="mt-1 font-semibold text-ink">{s.director.name}</p>
            <p className="mt-0.5 text-xs text-muted">
              {t("{n} films", { n: s.director.n })}
              {s.director.avg != null ? ` · ${t("avg {v}", { v: s.director.avg.toFixed(1) })}` : ""}
            </p>
          </div>
        ) : null}
      </section>

      {s.wall.length ? (
        <section className={card}>
          <h2 className="text-sm font-semibold text-ink">{t("Everything you watched in {year}", { year })}</h2>
          <ul className="mt-3 grid grid-cols-5 gap-1.5 sm:grid-cols-8 lg:grid-cols-12">
            {s.wall.map((x) => (
              <li key={x.id} title={`${x.title}${x.score != null ? ` · ${x.score}` : ""}`}>
                <Poster src={x.poster} title={x.title} className="aspect-[2/3] w-full text-[10px]" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Housekeeping for the year sits under its summary: it is rarely needed. */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        {fixedYear ? (
          <>
            <span className="font-medium text-ink"><PinIcon className={`${inlineIcon} mr-1`} />{t("{year} is fixed as of {date}", { year, date: fixedOn })}</span>
            <span>{t("Rewatching a title and changing its year won't change this page.")}</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (window.confirm(t("Fix {year} again from your list as it is now? Titles you've since moved to another year will leave it.", { year })))
                  void act(() => fixYear(year, watchedIn(items, year)));
              }}
              className="underline decoration-black/20 underline-offset-2 hover:text-ink"
            >
              {t("Fix again")}
            </button>
            <button type="button" disabled={busy} onClick={() => void act(() => unfixYear(year))} className="underline decoration-black/20 underline-offset-2 hover:text-ink">
              {t("Unfix")}
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy || !s.count} onClick={() => void act(() => fixYear(year, watchedIn(items, year)))} className={investingToolbarBtn}>
              {busy ? t("Saving…") : t("Fix {year}", { year })}
            </button>
            <span>{t("Keeps this year as it is now, so a rewatch you log under a later year won't take titles out of it. Best done at the end of the year.")}</span>
          </>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => void act(() => setHiddenYears([...hiddenYears, year]))}
          className="ml-auto underline decoration-black/20 underline-offset-2 hover:text-ink"
        >
          {t("Hide {year} here", { year })}
        </button>
        {error ? <span className="text-rose-700">{error}</span> : null}
      </div>
    </div>
  );
}
