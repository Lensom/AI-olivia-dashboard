/**
 * The 2027 strength programme behind the Sport roadmap: two whole-body workouts, A and B, on Monday, Wednesday and
 * Friday, one week A–B–A and the next B–A–B. The year is four stages of twelve working weeks and a control week each, and
 * the stage sets how many sets and repetitions a day asks for. All of it follows from the date, so Home, the calendar,
 * the Sport tab and the assistant show the same workout for a day; only that it was done is stored, with Sport's ticks.
 */

import type { BoardProgress } from "@/features/shared/roadmap-board";
import { addDays, weekday } from "@/features/life/roadmaps/schedule";

export type Exercise = {
  name: string;
  sets: number;
  reps: string;
  /** What one set is counted per: "на руку", "на ногу". */
  per?: string;
  rest: string;
  cue: string;
  /** Weight for the first workout. */
  start?: string;
  /** The next variant, for when 15 kg gets easy (and from stage 3). */
  harder?: string;
};
export type Letter = "A" | "B";

export const WORKOUTS: Record<Letter, Exercise[]> = {
  A: [
    { name: "Присідання з гантеллю біля грудей", sets: 3, reps: "8–12", rest: "2 хв", cue: "Пʼятки на підлозі, коліна в напрямку носків", start: "одна гантель 10 кг", harder: "дві гантелі на плечах, до 2 × 15 кг" },
    { name: "Віджимання, твій варіант", sets: 3, reps: "6–12", rest: "2 хв", cue: "Тіло рівне, лікті під 45°", harder: "ноги на стільці, далі з рюкзаком" },
    { name: "Тяга гантелі однією рукою в упорі", sets: 3, reps: "8–12", per: "на руку", rest: "90 с", cue: "Лікоть до кишені, корпус не крутити", start: "8–10 кг", harder: "пауза 2 с угорі, опускання 3–4 с" },
    { name: "Румунська тяга з гантелями", sets: 3, reps: "8–12", rest: "2 хв", cue: "Таз назад, спина рівна", start: "2 × 10 кг", harder: "на одній нозі, рука біля стіни для балансу" },
    { name: "Планка", sets: 3, reps: "30–60 с", rest: "60 с", cue: "Поперек не провисає" },
    { name: "Підйоми на носки стоячи", sets: 2, reps: "15–20", rest: "45 с", cue: "Пауза 1 с угорі" },
  ],
  B: [
    { name: "Болгарські присідання", sets: 3, reps: "8–12", per: "на ногу", rest: "90 с", cue: "Задня нога на дивані, опора на передню", start: "без ваги, потім 2 × 3–5 кг", harder: "пауза 2 с внизу" },
    { name: "Жим гантелей над головою стоячи", sets: 3, reps: "8–12", rest: "2 хв", cue: "Ребра вниз, не прогинатися", start: "2 × 5–6 кг" },
    { name: "Тяга двох гантелей у нахилі", sets: 3, reps: "8–12", rest: "2 хв", cue: "Пауза 1 с угорі", start: "2 × 7–8 кг", harder: "опускання 3–4 с, до 20 повторів" },
    { name: "Жим гантелей лежачи на підлозі", sets: 3, reps: "8–12", rest: "90 с", cue: "Плечі притиснуті, лікті мʼяко торкаються підлоги", start: "2 × 8 кг", harder: "віджимання з ногами на стільці, потім з рюкзаком" },
    { name: "Сідничний міст на одній нозі", sets: 3, reps: "10–15", per: "на ногу", rest: "60 с", cue: "Пауза 1 с угорі" },
    { name: "Згинання на біцепс", sets: 2, reps: "10–15", rest: "60 с", cue: "Без розгойдування", start: "2 × 5 кг" },
    { name: "Бокова планка", sets: 2, reps: "20–40 с", per: "на бік", rest: "45 с", cue: "Таз високо" },
  ],
};

/** The level test, before the start and on the Friday of every control week. */
export const TEST: { name: string; note: string }[] = [
  { name: "Віджимання від підлоги", note: "Кількість чистих повторів" },
  { name: "Тяга гантелі однією рукою", note: "Вага і повтори на кожну руку" },
  { name: "Болгарські присідання без ваги", note: "Повтори на кожну ногу" },
  { name: "Планка", note: "Секунди" },
  { name: "Вага, талія, фото", note: "Зранку натще" },
];

export type Stage = {
  n: 1 | 2 | 3 | 4;
  title: string;
  from: string;
  /** The Monday of its control week, the thirteenth. */
  control: string;
  to: string;
  /** Repetitions left in reserve at the end of a set. */
  reserve: string;
  /** The first three exercises of a workout: sets, and repetitions unless they keep their own. */
  main?: { sets: number; reps: string };
};

const START = "2027-01-04";
const stage = (n: Stage["n"], title: string, reserve: string, main?: Stage["main"]): Stage => {
  const from = addDays(START, (n - 1) * 91);
  return { n, title, from, control: addDays(from, 84), to: addDays(from, 90), reserve, main };
};

export const STAGES: Stage[] = [
  stage(1, "База", "3 повтори"),
  stage(2, "Обʼєм", "1–2 повтори", { sets: 4, reps: "8–12" }),
  stage(3, "Сила", "2 повтори", { sets: 4, reps: "6–10" }),
  stage(4, "Мʼязи", "1 повтор", { sets: 4, reps: "10–15" }),
];

const MAIN = 3;
/** Stage 3 asks for fewer repetitions of the overhead press than of the rest. */
const PRESS = WORKOUTS.B[1];

export type Workout = {
  day: string;
  stage: Stage;
  /** The stage's week, 1–13; the thirteenth is the control one. */
  week: number;
  /** "test" on the control week's Friday, instead of a workout. */
  kind: Letter | "test";
  exercises: Exercise[];
  /** What this week changes, if anything. */
  note: string;
};

/** The workout of a day, or null on a day without one. */
export function workoutOn(day: string): Workout | null {
  const slot = [0, 2, 4].indexOf(weekday(day)); // Monday, Wednesday, Friday
  const st = STAGES.find((s) => s.from <= day && day <= s.to);
  if (slot < 0 || !st) return null;
  const since = (iso: string) => Math.floor((Date.parse(day) - Date.parse(iso)) / (7 * 86_400_000));
  const week = since(st.from) + 1;
  const control = day >= st.control;
  if (control && slot === 2) return { day, stage: st, week, kind: "test", exercises: [], note: "Замість тренування — тест. Між вправами 3 хв; зупиняйся, коли ламається техніка." };

  const letter: Letter = (since(START) + slot) % 2 ? "B" : "A";
  const light = st.n === 1 && week <= 2;
  const exercises = WORKOUTS[letter].map((e, i) => {
    const main = i < MAIN ? st.main : undefined;
    const sets = main?.sets ?? e.sets;
    return {
      ...e,
      sets: control ? Math.ceil(sets / 2) : light ? Math.min(sets, 2) : sets,
      reps: main ? (st.n === 3 && e === PRESS ? "5–8" : main.reps) : e.reps,
    };
  });
  const note = control
    ? "Контрольний тиждень: підходів удвічі менше, у пʼятницю — тест."
    : light
      ? "Перші два тижні — по 2 підходи."
      : week === 7
        ? "Середина етапу: якщо ваги падають, сон гірший або ниють суглоби — цього тижня підходів удвічі менше."
        : "";
  return { day, stage: st, week, kind: letter, exercises, note };
}

/** What a done workout is stored under in Sport's progress. A test has a step of its own (sport.ts), so none. */
export const workoutId = (day: string) => `wo-${day}`;

/** A stage's workouts before its control week: how many there are, and how many are done. */
export function stageCount(s: Stage, progress: BoardProgress): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (let d = s.from; d < s.control; d = addDays(d, 1)) {
    if (!workoutOn(d)) continue;
    total++;
    if (progress[workoutId(d)] === 2) done++;
  }
  return { done, total };
}

/** "3 × 8–12 на руку". */
export const volume = (e: Exercise) => `${e.sets} × ${e.reps}${e.per ? ` ${e.per}` : ""}`;

export const workoutTitle = (w: Workout) => (w.kind === "test" ? "Контрольний тест" : `Тренування ${w.kind === "A" ? "А" : "Б"}`);

/** The next workout day from `day` on (the day itself counts), or null once the programme is over. */
export function nextWorkout(day: string): Workout | null {
  for (let d = day < START ? START : day; d <= STAGES[3].to; d = addDays(d, 1)) {
    const w = workoutOn(d);
    if (w) return w;
  }
  return null;
}

/** A workout in one line, for the assistant. */
export const workoutLine = (w: Workout) =>
  `${w.day}: ${workoutTitle(w)} (етап ${w.stage.n} «${w.stage.title}», тиждень ${w.week}) — ` +
  (w.kind === "test" ? TEST.map((x) => x.name) : w.exercises.map((e) => `${e.name} ${volume(e)}`)).join("; ") +
  `. ${w.kind === "test" ? "" : `Запас до відмови: ${w.stage.reserve}. `}${w.note}`;
