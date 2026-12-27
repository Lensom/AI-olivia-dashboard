/*
 * The year plan takes the job search's target and dates from Career → Weekly plan (career/plan.ts) instead of
 * repeating them, so moving the plan there moves these steps too.
 */

import { describe, expect, it } from "vitest";
import { checkpoint, OFFER, PLAN, stepDay, stepsOn } from "@/features/life/career/plan";
import { HABITS } from "@/features/life/roadmaps/habits";
import { PLANS_2027 } from "@/features/life/roadmaps/plans-2027";

const step = (id: string) => PLANS_2027.topics.flatMap((tp) => tp.items).find((i) => i.id === id)!;

describe("the year plan follows Career", () => {
  it("shows the weekly plan's steps on a day inside their week, each once", () => {
    let shown = 0;
    for (const w of PLAN)
      for (const i of w.groups.flatMap((g) => g.items)) {
        const day = stepDay(i.id);
        if (!day) continue;
        shown++;
        expect(day >= w.from && day <= w.to, i.id).toBe(true);
        expect(stepsOn(day)).toContain(i);
      }
    expect(shown).toBe(19);
  });

  it("puts the checkpoints, offer and widening on Career's days", () => {
    expect(step("jan-checkpoint").on).toBe(checkpoint(1).date);
    expect(step("mar-checkpoint").on).toBe(checkpoint(2).date);
    expect(step("mar-offer").on).toBe(OFFER.expected);
    expect(step("mar-planb").on).toBe(OFFER.widenBy);
  });

  it("names Career's salary target and starts mock interviews in Career's second week", () => {
    expect(step("apr-offer").name).toContain(OFFER.base.toLocaleString("en-US"));
    expect(PLANS_2027.lead).toContain(OFFER.role);
    expect(HABITS.find((h) => h.id === "mock")!.from).toBe(PLAN[1].from);
  });
});
