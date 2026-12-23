/*
 * The Sunday week review: which habits each week asks about, from the plan's start on 4 January to the weeks where
 * a habit starts or ends partway.
 */

import { describe, expect, it } from "vitest";
import { habitsOfWeek } from "@/features/life/roadmaps/habits";

const ids = (monday: string, sunday: string) => habitsOfWeek(sunday, monday).map((h) => h.id);

describe("habitsOfWeek", () => {
  it("spreads January's starts: sleep and water from 1 January, most from the first Monday, cooking from the second", () => {
    expect(ids("2026-12-28", "2027-01-03")).toEqual(["water", "sleep"]);
    const first = ids("2027-01-04", "2027-01-10");
    for (const id of ["train", "fastfood", "ro-daily", "apply"]) expect(first, id).toContain(id);
    expect(first).not.toContain("cook");
    expect(ids("2027-01-11", "2027-01-17")).toContain("cook");
  });

  it("reviews the first week of the plan without the mock interviews, which start in Career's second week", () => {
    const first = ids("2027-01-04", "2027-01-10");
    expect(first).toContain("apply");
    expect(first).toContain("train");
    expect(first).not.toContain("mock");
    expect(ids("2027-01-11", "2027-01-17")).toContain("mock");
  });

  it("asks about a habit only in a week it ran for most of", () => {
    // Strength and running start on Thursday 1 April: four days of that week, so it counts; three workouts and a new
    // dish a week ended on Wednesday.
    const april = ids("2027-03-29", "2027-04-04");
    expect(april).toContain("train4");
    expect(april).not.toContain("train");
    expect(april).not.toContain("dish");
    // Romanian ends on Wednesday 30 June, the weekly decision starts on Friday 1 October: three days each, left out.
    expect(ids("2027-06-28", "2027-07-04")).not.toContain("ro-daily");
    expect(ids("2027-09-27", "2027-10-03")).not.toContain("think");
    expect(ids("2027-10-04", "2027-10-10")).toContain("think");
  });
});
