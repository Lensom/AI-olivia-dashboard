/**
 * What the roadmaps, the career plan and the habits say, for the assistant (back/app/assistant/plan.py, `PlanPayload`).
 * They are written in the frontend, so the server knows only what is ticked; this goes with each question and is joined
 * there with the progress as saved. Loaded only when a question is asked: the roadmaps are long, and every page has the
 * chat's button.
 */

import { DAILY } from "@/features/life/career/guide";
import { PLAN, PLAN_GOAL, range, WEEKLY_BASE } from "@/features/life/career/plan";
import { ROADMAPS } from "@/features/life/roadmaps";
import { AREAS } from "@/features/life/roadmaps/areas";
import { HABITS } from "@/features/life/roadmaps/habits";
import { autoDays } from "@/features/life/roadmaps/schedule";

function build() {
  const defs = ROADMAPS.map((r) => r.def);
  const auto = autoDays(defs);
  return {
    roadmaps: Object.fromEntries(defs.map((d) => [d.slug, d.label])),
    items: defs.flatMap((def) =>
      def.topics.flatMap((topic) =>
        topic.items.map((i) => {
          const area = i.tag ?? def.area;
          return {
            roadmap: def.slug,
            id: i.id,
            name: i.name,
            hint: i.hint,
            topic: topic.title,
            area: area ? (AREAS[area]?.label ?? area) : "",
            day: auto.get(def.slug)?.get(i.id) ?? "",
            must: i.must,
            follows: i.follows ? { slug: i.follows.slug, ids: i.follows.ids } : null,
          };
        }),
      ),
    ),
    habits: HABITS.map((h) => ({ id: h.id, name: h.name, from_day: h.from, to_day: h.to })),
    career_goal: PLAN_GOAL,
    career_rhythm: [...WEEKLY_BASE.map((r) => `Щотижня — ${r.what}: ${r.target}. ${r.how}`), ...DAILY.map((d) => `Щодня — ${d}`)],
    career_weeks: PLAN.map((w) => ({
      label: w.label,
      goal: w.goal,
      from_day: w.from,
      to_day: w.to,
      applications: range(w.applications),
      items: w.groups.flatMap((g) => g.items.map((i) => ({ id: i.id, text: `${g.title}: ${i.text}` }))),
    })),
  };
}

let built: ReturnType<typeof build> | null = null;
/** The same for the whole visit, so it's worked out once. */
export const planPayload = () => (built ??= build());
