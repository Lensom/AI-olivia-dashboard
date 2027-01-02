"use client";

import { SPORT } from "@/features/life/roadmaps/sport";
import { SportProgramme } from "@/features/life/roadmaps/workout";
import { RoadmapTab } from "@/features/life/roadmaps/tab";

export default function SportRoadmapPage() {
  return <RoadmapTab def={SPORT} top={(progress, save, rhythm) => <SportProgramme progress={progress} rhythm={rhythm} onProgress={save} />} />;
}
