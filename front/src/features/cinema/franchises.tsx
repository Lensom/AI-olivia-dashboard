"use client";

import { LockIcon, StarIcon } from "@/components/layout/icons";
import { useEffect, useMemo, useState } from "react";
import { titleFromTmdb } from "@/features/cinema/add-from-tmdb";
import { errorText } from "@/features/cinema/title-dialog";
import type { CinemaCollection, CinemaTitle } from "@/features/cinema/types";
import { Poster } from "@/features/cinema/ui";
import { apiFetch } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";
import { useCinema } from "@/state/cinema-store";

export type FranchiseTier = "locked" | "bronze" | "silver" | "gold";

export const TIERS: Record<FranchiseTier, { label: string; ring: string; badge: string; card: string }> = {
  gold: {
    label: "Complete",
    ring: "#d4a017",
    badge: "bg-gradient-to-br from-amber-300 to-amber-500 text-amber-950",
    card: "border-amber-300 bg-gradient-to-br from-amber-50 to-white",
  },
  silver: { label: "Halfway there", ring: "#8f9bab", badge: "bg-gradient-to-br from-slate-200 to-slate-400 text-slate-900", card: "border-black/5 bg-white/90" },
  bronze: { label: "Started", ring: "#b8733a", badge: "bg-gradient-to-br from-orange-200 to-orange-400 text-orange-950", card: "border-black/5 bg-white/90" },
  locked: { label: "Not started", ring: "#cfc8bb", badge: "bg-well text-subtle", card: "border-dashed border-black/10 bg-white/60" },
};

/**
 * Big franchises (TMDB collection ids) shown even before you've added any of their films,
 * as "Not started" — so Star Wars is there to start collecting.
 */
const FEATURED_COLLECTIONS = [
  10, // Star Wars
  1241, // Harry Potter
  119, // The Lord of the Rings
  121938, // The Hobbit
  435259, // Fantastic Beasts
  645, // James Bond
  84, // Indiana Jones
  264, // Back to the Future
  2344, // The Matrix
  328, // Jurassic Park
  295, // Pirates of the Caribbean
  9485, // The Fast and the Furious
  87359, // Mission: Impossible
  528, // The Terminator
  8091, // Alien
  230, // The Godfather
  263, // The Dark Knight
  86311, // The Avengers
  131292, // Iron Man
  131295, // Captain America
  131296, // Thor
  284433, // Guardians of the Galaxy
  556, // Spider-Man (Raimi)
  531241, // Spider-Man (MCU)
  748, // X-Men
  1575, // Rocky
  1570, // Die Hard
  404609, // John Wick
  31562, // The Bourne
  726871, // Dune
  87096, // Avatar
  131635, // The Hunger Games
  33514, // Twilight
  173710, // Planet of the Apes (reboot)
  8945, // Mad Max
  304, // Ocean's
  86055, // Men in Black
  9888, // Home Alone
  115575, // Star Trek (reboot)
  8650, // Transformers
  86119, // The Hangover
  2883, // Kill Bill
  10194, // Toy Story
  2150, // Shrek
  8354, // Ice Age
  86066, // Despicable Me
  77816, // Kung Fu Panda
  14740, // Madagascar
  386382, // Frozen
  468222, // The Incredibles
  87118, // Cars
  89137, // How to Train Your Dragon
  137697, // Finding Nemo
];
const FEATURED = new Set(FEATURED_COLLECTIONS);

/** "Complete N franchises" goals, shown one at a time as the next thing to unlock. */
export const GOALS = [1, 3, 5, 10, 15, 25, 50, 100];

export type FranchisePart = CinemaCollection["parts"][number] & { mine: CinemaTitle | null; released: boolean };

export type Franchise = {
  id: number;
  name: string;
  poster: string;
  parts: FranchisePart[];
  released: number;
  watched: number;
  /** Released films not watched yet. */
  left: number;
  tier: FranchiseTier;
  /** Your average score over the films you've watched. */
  avgScore: number | null;
  /** Year you watched the last film of a complete franchise (when known). */
  completedYear: number | null;
  /** Next announced film, for a franchise that isn't over. */
  nextPart: FranchisePart | null;
};

export function tierOf(watched: number, released: number): FranchiseTier {
  if (!watched) return "locked";
  if (watched >= released) return "gold";
  return watched * 2 >= released ? "silver" : "bronze";
}

/** TMDB collections of the films in your library, with your progress through each. */
export function useFranchises(): { franchises: Franchise[]; isLoading: boolean } {
  const { token } = useAuth();
  const { items, isLoaded } = useCinema();
  // Kept with the ids they answer: an answer for an older list of titles isn't the current one.
  const [loaded, setLoaded] = useState<{ key: string; list: CinemaCollection[] } | null>(null);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  const idsKey = useMemo(
    () =>
      [...new Set([...items.map((x) => x.collection_id).filter((x): x is number => x != null), ...FEATURED_COLLECTIONS])]
        .sort((a, b) => a - b)
        .join(","),
    [items],
  );

  useEffect(() => {
    // Not before your titles are in: asked earlier, it would answer for the featured collections only.
    if (!token || !idsKey || !isLoaded) return;
    let alive = true;
    apiFetch<CinemaCollection[]>("/cinema/collections", { token, method: "POST", body: JSON.stringify(idsKey.split(",").map(Number)) })
      .then((list) => alive && setLoaded({ key: idsKey, list }))
      .catch(() => alive && setLoaded({ key: idsKey, list: [] }));
    return () => {
      alive = false;
    };
  }, [token, idsKey, isLoaded]);

  const franchises = useMemo(() => {
    const byId = new Map(items.filter((x) => x.tmdb_media === "movie" && x.tmdb_id).map((x) => [x.tmdb_id!, x]));
    return (loaded?.list ?? [])
      .map((c): Franchise => {
        const parts = c.parts.map((p) => ({ ...p, mine: byId.get(p.tmdb_id) ?? null, released: !!p.release_date && p.release_date <= today }));
        const released = parts.filter((p) => p.released);
        const seen = released.filter((p) => p.mine?.status === "watched");
        const scores = seen.map((p) => p.mine!.score).filter((s): s is number => s != null);
        const tier = tierOf(seen.length, released.length);
        const years = seen.map((p) => p.mine!.view_year).filter((y): y is number => y != null);
        return {
          id: c.id,
          name: c.name,
          poster: c.poster || parts.find((p) => p.poster)?.poster || "",
          parts,
          released: released.length,
          watched: seen.length,
          left: released.length - seen.length,
          tier,
          avgScore: scores.length ? scores.reduce((s, n) => s + n, 0) / scores.length : null,
          completedYear: tier === "gold" && years.length ? Math.max(...years) : null,
          nextPart: parts.find((p) => !p.released) ?? null,
        };
      })
      .filter((f) => f.released > 1 && (FEATURED.has(f.id) || f.parts.some((p) => p.mine)));
  }, [loaded, items, today]);

  return { franchises, isLoading: !isLoaded || (idsKey !== "" && loaded?.key !== idsKey) };
}

/** Closest to complete first (fewest films left), then the biggest. */
export const byProgress = (a: Franchise, b: Franchise) => a.left - b.left || b.watched / b.released - a.watched / a.released || b.released - a.released;

/** The collection poster in a progress ring, with the tier medal on it (also used for book series). */
export function FranchiseBadge({ f, size = 84 }: { f: Pick<Franchise, "name" | "poster" | "tier" | "watched" | "released">; size?: number }) {
  const t = useT();
  const tier = TIERS[f.tier];
  const stroke = 5;
  const r = size / 2 - stroke / 2;
  const c = 2 * Math.PI * r;
  const inner = size - stroke * 2 - 6;
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }} title={t(tier.label)}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle className="stroke-well" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tier.ring}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - f.watched / f.released)}
        />
      </svg>
      <span className="absolute overflow-hidden rounded-full" style={{ inset: stroke + 3, width: inner, height: inner }}>
        <Poster src={f.poster} title={f.name} className={`h-full w-full rounded-full ${f.tier === "locked" ? "opacity-50 grayscale" : ""}`} />
      </span>
      <span
        className={`absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold shadow ring-2 ring-white ${tier.badge}`}
        aria-hidden
      >
        {f.tier === "gold" ? <StarIcon className="h-3 w-3" /> : f.tier === "locked" ? <LockIcon className="h-3 w-3" /> : `${Math.round((f.watched / f.released) * 100)}`}
      </span>
    </span>
  );
}

/** Add a film of a franchise to the watchlist. */
export function usePlanPart() {
  const t = useT();
  const { token } = useAuth();
  const { update } = useCinema();
  const [adding, setAdding] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function plan(p: FranchisePart) {
    setAdding(p.tmdb_id);
    setError(null);
    try {
      const title = await titleFromTmdb(token, "movie", p.tmdb_id, p.animation ? "cartoon" : "film");
      await update((list) => [title, ...list]);
    } catch (e) {
      setError(t(errorText(e, "Could not save.")));
    } finally {
      setAdding(null);
    }
  }
  return { plan, adding, error };
}

/** The films of a franchise as a sticker album: watched in colour, the rest greyed with "+ Plan". */
export function PartsStrip({ f, plan, adding, size = 64 }: { f: Franchise; plan: (p: FranchisePart) => void; adding: number | null; size?: number }) {
  const t = useT();
  return (
    <ul className="flex gap-2 overflow-x-auto pb-1">
      {f.parts.map((p) => {
        const status = p.mine?.status;
        return (
          <li key={p.tmdb_id} className="shrink-0" style={{ width: size }}>
            <span className="relative block">
              <Poster src={p.poster} title={p.title} className={`aspect-[2/3] w-full ${status === "watched" ? "" : "opacity-40 grayscale"}`} />
              {status === "watched" ? (
                <span className="absolute right-1 top-1 rounded bg-emerald-600 px-1 text-[10px] font-semibold text-on-strong">✓</span>
              ) : null}
            </span>
            <span className="mt-1 block truncate text-[11px] text-ink-2" title={p.title}>
              {p.title}
            </span>
            <span className="block text-[10px] text-subtle">
              {!p.released
                ? (p.year ?? t("TBA"))
                : status === "watched"
                  ? p.mine?.score != null
                    ? `★ ${p.mine.score}`
                    : p.year
                  : status === "planned"
                    ? t("Planned")
                    : status === "watching"
                      ? t("Watching")
                      : status === "dropped"
                        ? t("Dropped")
                        : p.year}
            </span>
            {!p.mine && p.released ? (
              <button
                type="button"
                onClick={() => plan(p)}
                disabled={adding !== null}
                className="mt-0.5 rounded-full border border-black/10 bg-white px-2 py-0.5 text-[10px] font-medium text-ink-2 hover:bg-surface disabled:opacity-50"
                title={t("Add to your watchlist")}
              >
                {adding === p.tmdb_id ? "…" : `+ ${t("Plan")}`}
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
