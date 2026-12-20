import { COOKING } from "@/features/life/roadmaps/cooking";
import { FULLSTACK } from "@/features/life/roadmaps/fullstack";
import { LEARNING } from "@/features/life/roadmaps/learning";
import { PLANS_2027 } from "@/features/life/roadmaps/plans-2027";
import { ROMANIAN } from "@/features/life/roadmaps/romanian";
import { SPORT } from "@/features/life/roadmaps/sport";
import type { RoadmapDef } from "@/features/life/roadmaps/types";

/** The year all the roadmaps are for, shown once in the page's title instead of in each tab's name. */
export const ROADMAPS_YEAR = 2027;

/** The page's own first tab: all the roadmaps by month (by-month.tsx). */
export const BY_MONTH_HREF = "/life/roadmaps";

/** The Roadmaps page's roadmap tabs, in order, with the route each lives at. */
export const ROADMAPS: { def: RoadmapDef; href: string }[] = [
  { def: PLANS_2027, href: "/life/roadmaps/plans-2027" },
  { def: LEARNING, href: "/life/roadmaps/learning" },
  { def: FULLSTACK, href: "/life/roadmaps/fullstack" },
  { def: SPORT, href: "/life/roadmaps/sport" },
  { def: COOKING, href: "/life/roadmaps/cooking" },
  { def: ROMANIAN, href: "/life/roadmaps/romanian" },
];
