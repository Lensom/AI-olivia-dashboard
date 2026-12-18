/*
 * The roadmaps' days: date arithmetic, each item given a day inside its topic, and the item ids progress is stored
 * under (they must stay unique, or two items would share one tick).
 */

import { describe, expect, it } from "vitest";
import { ROADMAPS } from "@/features/life/roadmaps";
import { addDays, autoDays, carryDays, planByDay, plannedBetween, weekday } from "@/features/life/roadmaps/schedule";
import { item, look, type RoadmapDef } from "@/features/life/roadmaps/types";

const topic = (key: string, from: string, to: string, ids: string[], extra: object = {}) => ({
  key,
  title: key,
  look: look("stone", key),
  when: "",
  from,
  to,
  why: "",
  items: ids.map((id) => item(id, id, "")),
  ...extra,
});
const def = (slug: string, topics: RoadmapDef["topics"]): RoadmapDef => ({ slug, label: slug, lead: "", topics });

describe("dates", () => {
  it("adds days across months, years and the clock change", () => {
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-27", 2)).toBe("2027-03-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("counts weekdays from Monday", () => {
    expect(weekday("2027-01-04")).toBe(0); // a Monday
    expect(weekday("2027-01-10")).toBe(6); // a Sunday
  });
});

describe("giving items their days", () => {
  const plan = def("p", [
    topic("month", "2027-02-01", "2027-02-28", ["a", "b", "c", "d"]),
    { ...topic("dated", "2027-02-01", "2027-02-28", ["e"]), items: [{ ...item("e", "e", ""), on: "2027-02-14" }] },
    topic("habits", "2027-01-01", "2027-12-31", ["h1", "h2"], { ongoing: true }),
  ]);
  const days = autoDays([plan]).get("p")!;

  it("keeps every item inside its topic, in the topic's order", () => {
    const month = ["a", "b", "c", "d"].map((id) => days.get(id)!);
    for (const d of month) expect(d >= "2027-02-01" && d <= "2027-02-28").toBe(true);
    expect([...month].sort()).toEqual(month);
  });

  it("keeps an item's own day", () => {
    expect(days.get("e")).toBe("2027-02-14");
  });

  it("starts habits kept all year in its first three weeks", () => {
    for (const id of ["h1", "h2"]) expect(days.get(id)! < "2027-01-22").toBe(true);
  });

  it("puts a moved item on the day it was moved to, marked as moved", () => {
    const byDay = planByDay([plan], autoDays([plan]), { p: { a: "2027-03-01" } });
    const moved = plannedBetween(byDay, "2027-03-01", "2027-03-01");
    expect(moved.map((p) => [p.item.id, p.moved])).toEqual([["a", true]]);
  });
});

describe("the real roadmaps", () => {
  it("never use one item id twice within a roadmap", () => {
    for (const { def } of ROADMAPS) {
      const ids = def.topics.flatMap((tp) => tp.items.map((i) => i.id));
      expect(ids.filter((id, n) => ids.indexOf(id) !== n), def.slug).toEqual([]);
    }
  });

  it("give every dated topic's items a day inside it", () => {
    const auto = autoDays(ROADMAPS.map((r) => r.def));
    for (const { def } of ROADMAPS)
      for (const tp of def.topics) {
        if (!tp.from || !tp.to) continue;
        for (const i of tp.items) {
          const d = auto.get(def.slug)!.get(i.id)!;
          if (i.on) continue;
          expect(d >= tp.from && d <= tp.to, `${def.slug}/${i.id} on ${d}`).toBe(true);
        }
      }
  });
});

describe("carrying a month's leftovers into the next", () => {
  // February 2027 starts on a Monday.
  const start = "2027-02-01";

  it("uses weekdays of the first two weeks only, and gives back days in order", () => {
    const days = carryDays(12, start, () => 0);
    expect(days.every((d) => d >= start && d <= addDays(start, 13) && weekday(d) < 5)).toBe(true);
    expect([...days].sort()).toEqual(days);
  });

  it("spreads over the least busy days instead of piling on the first", () => {
    const busy = new Set(["2027-02-01", "2027-02-02"]);
    const days = carryDays(3, start, (d) => (busy.has(d) ? 5 : 0));
    expect(days).toEqual(["2027-02-03", "2027-02-04", "2027-02-05"]);
  });

  it("puts a second item on a day only once every weekday has one", () => {
    const days = carryDays(11, start, () => 0);
    expect(new Set(days).size).toBe(10);
  });
});
