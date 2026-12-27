"use client";

/*
 * Achievements: the medals, then the franchises. Franchises used to be a tab of their own, but they are achievements
 * too (tiers, progress rings, "Complete N franchises"), so they sit here under the medals. The old address
 * /cinematography/franchises redirects to #franchises (next.config.ts).
 */

import { GROUPS, useAchievements } from "@/features/cinema/achievements";
import { FranchisesBoard } from "@/features/cinema/franchises-board";
import { AchievementsBoard } from "@/features/shared/achievements";
import { useT } from "@/lib/i18n";
import { useCinema } from "@/state/cinema-store";
import { AchievementsSkeleton } from "@/components/skeletons/media";

export default function CinemaAchievementsPage() {
  const t = useT();
  const { isLoaded, loadError } = useCinema();
  const { achievements, isLoading } = useAchievements();

  if (loadError) return <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800">{t(loadError)}</p>;
  // Franchise medals need the TMDB collections, which arrive after the titles: wait, so the count doesn't jump.
  if (!isLoaded || isLoading) return <AchievementsSkeleton />;
  return (
    <div className="space-y-10">
      <AchievementsBoard achievements={achievements} groups={GROUPS} />
      <section id="franchises" aria-labelledby="franchises-title" className="scroll-mt-24 space-y-4 border-t border-black/5 pt-8">
        <h2 id="franchises-title" className="text-xl font-semibold text-ink">{t("Franchises")}</h2>
        <FranchisesBoard />
      </section>
    </div>
  );
}
