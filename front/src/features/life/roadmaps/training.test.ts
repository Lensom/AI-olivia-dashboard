/*
 * The strength programme by date: the A/B rotation, the four stages' sets and repetitions, and the control weeks. The
 * Sport roadmap's stages must sit on the same days.
 */

import { describe, expect, it } from "vitest";
import { addDays, weekday } from "@/features/life/roadmaps/schedule";
import { SPORT } from "@/features/life/roadmaps/sport";
import { PLANS_2027 } from "@/features/life/roadmaps/plans-2027";
import { withFollows } from "@/features/life/roadmaps/types";
import { cardioOn, monthWorkouts, nextWorkout, stageCount, STAGES, volume, weightHint, workoutOn } from "@/features/life/roadmaps/training";

const kinds = (monday: string) => [0, 2, 4].map((n) => workoutOn(addDays(monday, n))!.kind);
const volumes = (day: string) => workoutOn(day)!.exercises.map(volume);

describe("the strength programme", () => {
  it("has the plan's dates", () => {
    expect(STAGES.map((s) => [s.from, s.control, s.to])).toEqual([
      ["2027-01-04", "2027-03-29", "2027-04-04"],
      ["2027-04-05", "2027-06-28", "2027-07-04"],
      ["2027-07-05", "2027-09-27", "2027-10-03"],
      ["2027-10-04", "2027-12-27", "2028-01-02"],
    ]);
    expect(STAGES.every((s) => weekday(s.from) === 0)).toBe(true);
  });

  it("goes A–B–A one week and B–A–B the next, on Monday, Wednesday and Friday only", () => {
    expect(kinds("2027-01-04")).toEqual(["A", "B", "A"]);
    expect(kinds("2027-01-11")).toEqual(["B", "A", "B"]);
    expect(workoutOn("2027-01-05")).toBeNull();
    expect(workoutOn("2027-01-01")).toBeNull();
  });

  it("starts with two sets, then follows the tables", () => {
    expect(workoutOn("2027-01-04")!.exercises.every((e) => e.sets === 2)).toBe(true);
    expect(volumes("2027-01-18")).toEqual(["3 × 8–12", "3 × 6–12", "3 × 8–12 на руку", "3 × 8–12", "3 × 25–60 с", "2 × 15–20"]);
    expect(volumes("2027-01-20")[0]).toBe("3 × 6–12 на ногу");
  });

  it("asks for four sets of the first three exercises from stage 2, each stage with its repetitions", () => {
    const a2 = ["2027-04-05", "2027-04-07"].map((d) => workoutOn(d)!).find((w) => w.kind === "A")!;
    expect(a2.exercises.slice(0, 4).map(volume)).toEqual(["4 × 8–12", "4 × 8–12", "4 × 8–12 на руку", "3 × 8–12"]);
    const b3 = ["2027-07-05", "2027-07-07"].map((d) => workoutOn(d)!).find((w) => w.kind === "B")!;
    expect(b3.exercises.slice(0, 4).map(volume)).toEqual(["4 × 6–10 на ногу", "4 × 5–8", "4 × 6–10", "3 × 8–12"]);
    const a4 = ["2027-10-04", "2027-10-06"].map((d) => workoutOn(d)!).find((w) => w.kind === "A")!;
    expect(a4.exercises.slice(0, 4).map(volume)).toEqual(["4 × 10–15", "4 × 10–15", "4 × 10–15 на руку", "3 × 8–12"]);
  });

  it("halves the sets in a control week and tests on its Friday", () => {
    expect(workoutOn("2027-06-28")!.exercises.map((e) => e.sets).slice(0, 4)).toEqual([2, 2, 2, 2]);
    for (const day of ["2027-04-02", "2027-07-02", "2027-10-01", "2027-12-31"]) expect(workoutOn(day)!.kind, day).toBe("test");
  });

  it("counts a stage's 36 workouts without its control week", () => {
    for (const s of STAGES) expect(stageCount(s, {}).total).toBe(36);
    expect(stageCount(STAGES[0], { "wo-2027-01-04": 2, "wo-2027-03-29": 2 }).done).toBe(1);
  });

  it("finds the next workout, from before the start to the end", () => {
    expect(nextWorkout("2026-12-27")!.day).toBe("2027-01-04");
    expect(nextWorkout("2027-01-05")!.day).toBe("2027-01-06");
    expect(nextWorkout("2028-01-01")).toBeNull();
  });

  it("gives the first two weeks the weights found by the January test", () => {
    const first = workoutOn("2027-01-04")!;
    expect(weightHint(first, first.exercises[2])).toBe("Старт: 6 кг × 10 на руку");
    const later = workoutOn("2027-01-18")!;
    expect(weightHint(later, later.exercises[2])).toBe("");
    expect(weightHint(later, later.exercises[1])).toContain("3 × 12");
  });

  it("puts a skill after Monday's and Friday's workouts from stage 2, not in a control week", () => {
    expect(workoutOn("2027-01-18")!.skill).toBe("");
    expect(["2027-04-05", "2027-04-07", "2027-04-09"].map((d) => !!workoutOn(d)!.skill)).toEqual([true, false, true]);
    expect(workoutOn("2027-06-28")!.skill).toBe("");
  });

  it("changes cardio over the year, with the long run on Saturdays", () => {
    expect(cardioOn("2027-01-05")).toContain("ходьба");
    expect(cardioOn("2027-07-06")).toContain("Легка");
    expect(cardioOn("2027-07-10")).toContain("Довга");
    expect(cardioOn("2027-11-02")).toContain("Під дахом");
  });

  it("gives every month of the year plan its workouts, done with five of six", () => {
    const all = PLANS_2027.topics.map((_, n) => monthWorkouts(String(n + 1).padStart(2, "0")));
    // Four stages of 36 and their control weeks' Mondays and Wednesdays.
    expect(all.flatMap((m) => m.ids)).toHaveLength(4 * 38);
    const jan = all[0];
    expect([jan.ids.length, jan.need, jan.last]).toEqual([12, 10, "2027-01-29"]);
    const state = (n: number) => withFollows(PLANS_2027, { sport: Object.fromEntries(jan.ids.slice(0, n).map((id) => [id, 2 as const])) })["sport-01"];
    expect([state(0), state(9), state(10)]).toEqual([undefined, 1, 2]);
  });

  it("is what the Sport roadmap's stages are dated by", () => {
    for (const s of STAGES) {
      const topic = SPORT.topics.find((tp) => tp.key === `stage${s.n}`)!;
      expect(topic.from).toBe(s.from);
      expect(topic.items.find((i) => i.id === `st${s.n}-test`)!.on).toBe(addDays(s.control, 4));
    }
  });
});
