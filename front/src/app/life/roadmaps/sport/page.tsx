"use client";

import { SPORT } from "@/features/life/roadmaps/sport";
import { SportProgramme } from "@/features/life/roadmaps/workout";
import { RoadmapTab } from "@/features/life/roadmaps/tab";

export default function SportRoadmapPage() {
  return <RoadmapTab def={SPORT} top={(progress, save) => <SportProgramme progress={progress} onProgress={save} />} />;
}
