import { describe, expect, it } from "vitest";
import { planPayload } from "@/features/assistant/plan";
import { ROADMAPS } from "@/features/life/roadmaps";

// The limits are PlanPayload's in back/app/assistant/plan.py: over them the server refuses every question.
describe("the plan sent to the assistant", () => {
  const plan = planPayload("2027-01-04");

  it("has every roadmap item, each under a roadmap with a name", () => {
    const all = ROADMAPS.flatMap((r) => r.def.topics.flatMap((t) => t.items));
    expect(plan.items).toHaveLength(all.length);
    expect(plan.items.every((i) => plan.roadmaps[i.roadmap])).toBe(true);
  });

  it("gives items their calendar day as an ISO date", () => {
    const days = plan.items.map((i) => i.day).filter(Boolean);
    expect(days.length).toBeGreaterThan(plan.items.length / 2);
    expect(days.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))).toBe(true);
  });

  it("stays within what the server takes", () => {
    expect(plan.items.length).toBeLessThanOrEqual(2000);
    expect(plan.workouts).toHaveLength(7); // three weeks' Mondays, two weeks' Wednesdays and Fridays
    expect(plan.habits.length).toBeLessThanOrEqual(100);
    expect(plan.career_weeks.length).toBeLessThanOrEqual(60);
    expect(plan.career_rhythm.length).toBeLessThanOrEqual(20);
    expect(Math.max(...plan.career_weeks.map((w) => w.items.length))).toBeLessThanOrEqual(60);
    expect(Math.max(...plan.items.map((i) => i.follows?.ids.length ?? 0))).toBeLessThanOrEqual(300);
    const texts = [
      ...plan.items.flatMap((i) => [i.name, i.hint, i.topic]),
      ...plan.career_rhythm,
      ...plan.workouts,
      ...plan.career_weeks.flatMap((w) => [w.goal, ...w.items.map((i) => i.text)]),
    ];
    expect(Math.max(...texts.map((s) => s.length))).toBeLessThanOrEqual(1000);
    const ids = [...plan.items.map((i) => i.id), ...plan.habits.map((h) => h.id), ...plan.career_weeks.flatMap((w) => w.items.map((i) => i.id))];
    expect(Math.max(...ids.map((s) => s.length))).toBeLessThanOrEqual(60);
  });
});
