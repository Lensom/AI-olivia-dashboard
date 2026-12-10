"use client";

import { RoadmapBoard } from "@/features/shared/roadmap-board";
import { useRoadmapProgress, withFollows, type RoadmapDef } from "@/features/life/roadmaps/types";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/state/auth-store";

/** One roadmap of the Roadmaps page, with its progress loaded and saved. */
export function RoadmapTab({ def }: { def: RoadmapDef }) {
  const t = useT();
  const { token } = useAuth();
  const { doc, error, save } = useRoadmapProgress(token);
  return (
    <div className="space-y-4">
      {error ? <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800" role="alert">{t(error)}</p> : null}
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
        <p className="text-sm text-subtle">{t("Loading…")}</p>
      )}
    </div>
  );
}
