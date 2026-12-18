/*
 * The year plan takes the job search's target and dates from Career → Weekly plan (career/plan.ts) instead of
 * repeating them, so moving the plan there moves these steps too.
 */

import { describe, expect, it } from "vitest";
import { checkpoint, OFFER, PLAN } from "@/features/life/career/plan";
import { HABITS } from "@/features/life/roadmaps/habits";
import { PLANS_2027 } from "@/features/life/roadmaps/plans-2027";

const step = (id: string) => PLANS_2027.topics.flatMap((tp) => tp.items).find((i) => i.id === id)!;

describe("the year plan follows Career", () => {
  it("puts the search's start, checkpoints, offer and widening on Career's days", () => {
    expect(step("jan-cv").on).toBe(PLAN[0].from);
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
