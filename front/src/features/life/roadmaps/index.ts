import { COOKING } from "@/features/life/roadmaps/cooking";
import { PLANS_2027 } from "@/features/life/roadmaps/plans-2027";
import { ROMANIAN } from "@/features/life/roadmaps/romanian";
import { SPORT } from "@/features/life/roadmaps/sport";
import type { RoadmapDef } from "@/features/life/roadmaps/types";

/** The Roadmaps page's tabs, in order, with the route each lives at. */
export const ROADMAPS: { def: RoadmapDef; href: string }[] = [
  { def: PLANS_2027, href: "/life/roadmaps" },
  { def: SPORT, href: "/life/roadmaps/sport" },
  { def: COOKING, href: "/life/roadmaps/cooking" },
  { def: ROMANIAN, href: "/life/roadmaps/romanian" },
];
