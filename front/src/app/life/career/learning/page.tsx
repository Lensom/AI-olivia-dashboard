"use client";

import { useMemo, useState } from "react";
import { investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { parseBackupCode, ROADMAP, TRACKS, type Progress } from "@/features/life/career/roadmap";
import { useCareer } from "@/features/life/career/store";
import { RoadmapBoard, type BoardTopic } from "@/features/shared/roadmap-board";
import { useT } from "@/lib/i18n";

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";

export default function CareerLearningPage() {
  const t = useT();
  const { data, update } = useCareer();
  const progress = data.progress;
  const [code, setCode] = useState("");
  const [note, setNote] = useState<string | null>(null);
  function save(next: Progress) {
    update(["progress"], () => ({ progress: next }));
  }

  const topics = useMemo<BoardTopic[]>(() => ROADMAP.map((tp) => ({ ...tp, key: tp.title, look: TRACKS[tp.track] })), []);

  function importCode() {
    const parsed = parseBackupCode(code);
    if (!parsed) {
      setNote(t("The code wasn't recognised. Paste it whole, as “Copy progress code” gave it."));
      return;
    }
    save({ ...progress, ...parsed });
    setCode("");
    setNote(t("Progress brought over: {n} items.", { n: Object.keys(parsed).length }));
  }

  return (
    <div className="space-y-5">
        <RoadmapBoard topics={topics} progress={progress} onChange={save} />

        <details className={card}>
          <summary className="cursor-pointer text-sm font-semibold text-ink">{t("Bring over progress from the HTML roadmap")}</summary>
          <div className="mt-3 space-y-2">
            <p className="text-xs text-muted">
              {t("In the old page press “Copy progress code” and paste it here. Items done or in progress there are added to what's here; your progress is now saved on the server, on every device.")}
            </p>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              rows={2}
              aria-label={t("Progress code")}
              className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-black/25"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={importCode} disabled={!code.trim()} className={`${investingToolbarBtn} disabled:opacity-40`}>
                {t("Bring over")}
              </button>
              {note ? <span className="text-xs text-muted" role="status">{note}</span> : null}
            </div>
          </div>
        </details>
    </div>
  );
}
