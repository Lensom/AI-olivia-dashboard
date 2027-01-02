/*
 * Learning is two roadmaps, one after the other: AI first, then fullstack (Node.js and NestJS). The year plan's
 * learning steps sum them up, so a topic key mistyped there would leave a step that never ticks.
 */

import { describe, expect, it } from "vitest";
import { workoutOn } from "@/features/life/roadmaps/training";
import { ROADMAPS } from "@/features/life/roadmaps";
import { FULLSTACK } from "@/features/life/roadmaps/fullstack";
import { LEARNING } from "@/features/life/roadmaps/learning";

const dated = (topics: typeof LEARNING.topics) => topics.filter((tp) => tp.from && tp.to);

describe("learning", () => {
  it("starts fullstack a week after AI learning ends, after the year plan's light week", () => {
    const aiEnd = dated(LEARNING.topics).map((tp) => tp.to!).sort().at(-1)!;
    const fsStart = dated(FULLSTACK.topics).map((tp) => tp.from!).sort()[0];
    const next = new Date(`${aiEnd}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 8);
    expect(fsStart).toBe(next.toISOString().slice(0, 10));
  });

  it("gives every item an id of its own within its roadmap", () => {
    for (const def of [LEARNING, FULLSTACK]) {
      const ids = def.topics.flatMap((tp) => tp.items.map((i) => i.id));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("points every summary step at items that exist", () => {
    for (const { def } of ROADMAPS)
      for (const tp of def.topics)
        for (const i of tp.items) {
          if (!i.follows) continue;
          const target = ROADMAPS.find((r) => r.def.slug === i.follows!.slug)!.def;
          const known = new Set(target.topics.flatMap((t) => t.items.map((x) => x.id)));
          // A workout has no step of its own: its tick is kept under its day.
          const exists = (id: string) => known.has(id) || (id.startsWith("wo-") && !!workoutOn(id.slice(3)));
          for (const id of i.follows.ids) expect(exists(id), `${i.id} → ${id}`).toBe(true);
        }
  });
});
