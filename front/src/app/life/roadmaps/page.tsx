"use client";

import { CareerProvider } from "@/features/life/career/store";
import { RoadmapsByMonth } from "@/features/life/roadmaps/by-month";

export default function RoadmapsByMonthPage() {
  // The calendar shows the steps of Career's weekly plan too, ticked in Career's own document.
  return (
    <CareerProvider>
      <RoadmapsByMonth />
    </CareerProvider>
  );
}
