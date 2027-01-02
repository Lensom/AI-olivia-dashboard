"use client";

import type { ReactNode } from "react";
import { RoadmapBoard, type BoardProgress } from "@/features/shared/roadmap-board";
import { useRoadmapProgress, withFollows, type RoadmapDef } from "@/features/life/roadmaps/types";
import { RHYTHM } from "@/features/life/roadmaps/habits";
import { useT } from "@/lib/i18n";
import { RoadmapSkeleton } from "@/components/skeletons/life";

/**
 * One roadmap of the Roadmaps page, with its progress loaded and saved. `top` draws what goes above the board from the
 * same progress and the weekly rhythm's: a second copy of the document on the page would overwrite this one's changes.
 */
export function RoadmapTab({ def, top }: { def: RoadmapDef; top?: (progress: BoardProgress, save: (slug: string, next: BoardProgress) => void, rhythm: BoardProgress) => ReactNode }) {
  const t = useT();
  const { doc, error, save } = useRoadmapProgress();
  return (
    <div className="space-y-4">
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800" role="alert">{t(error)}</p> : null}
      {doc && top ? top(withFollows(def, doc.progress), save, doc.progress[RHYTHM] ?? {}) : null}
      {doc ? (
        <RoadmapBoard
          topics={def.topics}
          tags={def.tags}
          lead={def.lead}
          finish={def.finish}
          dates
          progress={withFollows(def, doc.progress)}
          onChange={(next) => save(def.slug, next)}
        />
      ) : error ? null : (
        <RoadmapSkeleton />
      )}
    </div>
  );
}
