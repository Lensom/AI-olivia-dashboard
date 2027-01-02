"use client";

/*
 * The day's strength workout (training.ts), as a table to train by: on Home, in the calendar's day and at the top of
 * the Sport tab, to tick once it's done. Which exercises, sets and repetitions follow from the date; the tick is kept
 * with Sport's progress.
 */

import { useState } from "react";
import { addDays, localDay, weekday } from "@/features/life/roadmaps/schedule";
import { nextWorkout, STAGES, stageCount, TEST, volume, weightHint, workoutId, workoutOn, workoutTitle, type Workout } from "@/features/life/roadmaps/training";
import { RHYTHM, rhythmId, rhythmOn } from "@/features/life/roadmaps/habits";
import { Row } from "@/features/life/roadmaps/day-plan";
import type { BoardProgress } from "@/features/shared/roadmap-board";
import { useLocale, useT } from "@/lib/i18n";

const RULES = [
  "Розминка 5 хв: марш на місці, кола руками, 10 присідань, 10 нахилів з рівною спиною, 8 віджимань від столу. Потім один легкий підхід першої вправи.",
  "Спершу додавай повтори, потім вагу: щоразу хоч один повтор більше. Верхня межа в усіх підходах — наступна вага або складніший варіант, і знову з нижньої межі.",
  "Після підходу лишається більше 4 повторів у запасі — додай 1–2 кг, менше 2 — зменш.",
  "Застряг на трьох тренуваннях поспіль — тиждень удвічі менше підходів, потім далі.",
  "З 15 кг виходять усі підходи по 12 — переходь на складніший варіант: присідання з двома гантелями на плечах, румунська тяга на одній нозі, тяга з паузою 2 с угорі, віджимання з ногами на стільці замість жиму лежачи.",
  "Гантелі стали легкими: опускання 3–4 с, пауза 2 с внизу, робота однією рукою чи ногою, до 20–25 повторів.",
  "Мало часу — перші три вправи по 2 підходи, близько 20 хвилин. Погано спав — ті самі ваги, на підхід менше.",
  "Пропустив тиждень — продовжуй з того ж місця; два й більше — перший тиждень на підхід менше і вага на 10–20% нижча.",
  "У поїздці — двічі на тиждень по 3 підходи: віджимання, болгарські присідання, міст на одній нозі, планка, тяга рюкзака.",
  "Біль у грудях, непритомність, сильне запаморочення або незвична задишка — зупинись і клич швидку. Різкий біль у суглобі — прибери вправу; не минає за тиждень — до лікаря.",
];

function Exercises({ w }: { w: Workout }) {
  if (w.kind === "test")
    return (
      <ul className="divide-y divide-black/5">
        {TEST.map((x) => (
          <li key={x.name} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2 text-sm">
            <span className="text-ink">{x.name}</span>
            <span className="text-xs tabular-nums text-muted">
              {x.note}. 2 січня: {x.start}
              {x.goals[w.stage.n] ? <span className="font-semibold text-ink-2"> → ціль: {x.goals[w.stage.n]}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    );
  return (
    <ol className="divide-y divide-black/5">
      {w.exercises.map((e) => {
        const extra = weightHint(w, e);
        return (
          <li key={e.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2">
            <span className="text-sm font-medium text-ink">{e.name}</span>
            <span className="text-right text-sm font-semibold tabular-nums text-ink">{volume(e)}</span>
            <span className="text-xs leading-snug text-muted">
              {e.cue}
              {extra ? <span className="block text-ink-2">{extra}</span> : null}
            </span>
            <span className="text-right text-xs tabular-nums text-subtle">{e.rest}</span>
          </li>
        );
      })}
    </ol>
  );
}

const heading = (w: Workout) => `Етап ${w.stage.n} «${w.stage.title}», тиждень ${w.week} з 13`;

type Ticks = { /** Sport's progress. */ progress: BoardProgress; onProgress: (slug: string, next: BoardProgress) => void };

/** A day's workout; nothing on a day without one. The test is ticked as Sport's own step, so it has no button here. */
export function DayWorkout({ day, progress, onProgress }: { day: string } & Ticks) {
  const t = useT();
  const w = workoutOn(day);
  if (!w) return null;
  const id = workoutId(day);
  const done = progress[id] === 2;
  const toggle = () => {
    const next = { ...progress };
    if (done) delete next[id];
    else next[id] = 2;
    onProgress("sport", next);
  };
  return (
    <section aria-label={workoutTitle(w)} className={`rounded-xl border px-3.5 py-3 ${done ? "border-emerald-500 bg-emerald-50" : "border-black/10"}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h3 className="text-sm font-semibold text-ink">{workoutTitle(w)}</h3>
        <span className="text-xs text-muted">{heading(w)}</span>
        {w.kind === "test" ? null : <span className="text-xs text-muted sm:ml-auto">У запасі: {w.stage.reserve}</span>}
      </div>
      {w.note ? <p className="mt-1 text-xs text-ink-2">{w.note}</p> : null}
      <div className="mt-1.5">
        <Exercises w={w} />
      </div>
      {w.skill ? <p className="border-t border-black/5 pt-2 text-xs leading-snug text-muted">За бажанням, 5–7 хв після тренування. {w.skill}</p> : null}
      {w.kind === "test" ? null : (
        <button
          type="button"
          aria-pressed={done}
          onClick={toggle}
          className={`mt-2 w-full rounded-lg px-3 py-2 text-sm font-semibold transition ${done ? "bg-emerald-600 text-on-strong" : "border border-black/10 text-ink-2 hover:bg-surface"}`}
        >
          {t(done ? "✓ Workout done" : "Mark workout done")}
        </button>
      )}
    </section>
  );
}

/** What a day of the week is, for its button. */
function dayLabel(day: string) {
  const w = workoutOn(day);
  if (w) return w.kind === "test" ? "Тест" : workoutTitle(w);
  return rhythmOn(day).some((h) => h.id === "cardio") ? "Кардіо" : "Відпочинок";
}

/**
 * The Sport tab's programme: the week day by day, today's workout or the next one open, and the rules. Cardio and
 * weighing in are the weekly rhythm's, so they are ticked there and show as done in the calendar too.
 */
export function SportProgramme({ progress, rhythm, onProgress }: Ticks & { /** The weekly rhythm's ticks. */ rhythm: BoardProgress }) {
  const t = useT();
  const locale = useLocale();
  const [first] = useState(() => nextWorkout(localDay()));
  const [day, setDay] = useState(first?.day ?? "");
  if (!first) return null;
  const monday = addDays(day, -weekday(day));
  const shown = workoutOn(monday) ?? first;
  const count = stageCount(shown.stage, progress);
  const days = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(monday, n));
  const habits = rhythmOn(day).filter((h) => h.area === "sport");
  const isDone = (d: string) => progress[workoutId(d)] === 2 || rhythm[`cardio-${d}`] === 2 || (workoutOn(d)?.kind === "test" && progress[`st${shown.stage.n}-test`] === 2);
  const date = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const move = (by: number) => setDay(addDays(day, by));
  const arrow = "rounded-full border border-black/10 px-2.5 py-1 text-sm text-ink-2 hover:bg-surface disabled:opacity-40";
  return (
    <section aria-label={t("Workouts")} className="space-y-3 rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-semibold text-ink">{t("Workouts")}</h2>
        <span className="mr-auto text-xs tabular-nums text-muted">{t("Stage {s}: {d} of {n} done", { s: shown.stage.n, d: count.done, n: count.total })}</span>
        <button type="button" className={arrow} disabled={monday <= STAGES[0].from} onClick={() => move(-7)} aria-label={t("Previous week")}>
          ←
        </button>
        <button type="button" className={arrow} disabled={addDays(monday, 7) > STAGES[3].to} onClick={() => move(7)} aria-label={t("Next week")}>
          →
        </button>
      </div>
      <div className="grid grid-cols-4 gap-1.5 md:grid-cols-7">
        {days.map((d) => {
          return (
            <button
              key={d}
              type="button"
              aria-pressed={d === day}
              onClick={() => setDay(d)}
              className={`min-w-0 rounded-xl border px-2 py-1.5 text-left transition ${d === day ? "border-ink bg-ink text-paper" : "border-black/10 text-ink-2 hover:bg-surface"}`}
            >
              <span className="block text-xs opacity-80">{date.format(new Date(`${d}T00:00:00Z`))}</span>
              <span className={`block text-xs leading-snug ${workoutOn(d) ? "font-semibold" : ""}`}>
                {isDone(d) ? "✓ " : ""}
                {dayLabel(d)}
              </span>
            </button>
          );
        })}
      </div>
      <DayWorkout day={day} progress={progress} onProgress={onProgress} />
      {habits.length ? (
        <ul className="grid gap-1.5">
          {habits.map((h) => {
            const id = rhythmId(h, day);
            const done = rhythm[id] === 2;
            const toggle = () => {
              const next = { ...rhythm };
              if (done) delete next[id];
              else next[id] = 2;
              onProgress(RHYTHM, next);
            };
            return <Row key={id} done={done} name={h.on!.name} note={h.on!.noteOn?.(day) ?? h.on!.note} onToggle={toggle} />;
          })}
        </ul>
      ) : workoutOn(day) ? null : (
        <p className="rounded-xl border border-black/10 px-3.5 py-3 text-sm text-ink-2">Відпочинок: без тренувань, звичайна прогулянка і 7–9 годин сну.</p>
      )}
      <details>
        <summary className="cursor-pointer text-sm font-medium text-ink-2 hover:text-ink">{t("How to train and progress")}</summary>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-2">
          {RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
