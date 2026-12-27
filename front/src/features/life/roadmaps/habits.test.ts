/*
 * The Sunday week review: which habits each week asks about, from the plan's start on 4 January to the weeks where
 * a habit starts or ends partway.
 */

import { describe, expect, it } from "vitest";
import { HABITS, habitsOfWeek, rhythmId, rhythmOn } from "@/features/life/roadmaps/habits";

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
    // Олівер's sessions start on Thursday 1 April: four days of that week, so it counts; a new dish a week ended on
    // Wednesday.
    const april = ids("2027-03-29", "2027-04-04");
    expect(april).toContain("dog-work");
    expect(april).toContain("train");
    expect(april).not.toContain("dish");
    // Romanian ends on Wednesday 30 June, the weekly decision starts on Friday 1 October: three days each, left out.
    expect(ids("2027-06-28", "2027-07-04")).not.toContain("ro-daily");
    expect(ids("2027-09-27", "2027-10-03")).not.toContain("think");
    expect(ids("2027-10-04", "2027-10-10")).toContain("think");
  });
});

describe("the weekly rhythm", () => {
  const on = (day: string) => rhythmOn(day).map((h) => h.id);

  it("puts a habit on its weekdays while it runs, clear of the workouts' days for cardio", () => {
    expect(on("2027-01-05")).toEqual(["cardio", "apply", "messages", "ro-daily"]); // a Tuesday
    expect(on("2027-01-04")).not.toContain("cardio");
    expect(on("2027-01-12")).toContain("cook"); // from 11 January
    expect(on("2027-01-01")).toEqual([]);
  });

  it("keeps ticks under ids the server takes, and fewer in the year than it allows", () => {
    let n = 0;
    for (let ms = Date.parse("2027-01-01"); ms <= Date.parse("2027-12-31"); ms += 86_400_000) {
      const day = new Date(ms).toISOString().slice(0, 10);
      for (const h of rhythmOn(day)) {
        n++;
        expect(rhythmId(h, day)).toMatch(/^[a-z0-9][a-z0-9-]{0,39}$/);
      }
    }
    expect(n).toBeLessThan(3000);
    expect(HABITS.filter((h) => h.on && !h.on.name)).toEqual([]);
  });
});
