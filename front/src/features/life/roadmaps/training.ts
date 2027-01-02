/**
 * The 2027 strength programme behind the Sport roadmap: two whole-body workouts, A and B, on Monday, Wednesday and
 * Friday, one week A–B–A and the next B–A–B. The year is four stages of twelve working weeks and a control week each, and
 * the stage sets how many sets and repetitions a day asks for. All of it follows from the date, so Home, the calendar,
 * the Sport tab, the year plan and the assistant show the same workout for a day; only that it was done is stored, with
 * Sport's ticks. Starting weights and the first goals come from the level test of 2 January 2027.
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
  /** Weight and repetitions for the first set of the first two weeks. */
  start: string;
  /** The next step while the weights still grow (stages 1 and 2), and when to take it. */
  next?: string;
  /** The next variant, for when 15 kg gets easy (and from stage 3). */
  harder?: string;
};
export type Letter = "A" | "B";

export const WORKOUTS: Record<Letter, Exercise[]> = {
  A: [
    { name: "Присідання з гантеллю біля грудей", sets: 3, reps: "8–12", rest: "2 хв", cue: "Пʼятки на підлозі, коліна в напрямку носків", start: "одна гантель 10 кг × 10", harder: "дві гантелі на плечах, до 2 × 15 кг" },
    { name: "Віджимання від підлоги", sets: 3, reps: "6–12", rest: "2 хв", cue: "Тіло рівне, лікті під 45°", start: "своя вага × 10", next: "ноги на стільці, коли вийде 3 × 12 чисто", harder: "ноги на стільці, далі з рюкзаком" },
    { name: "Тяга гантелі однією рукою в упорі", sets: 3, reps: "8–12", per: "на руку", rest: "90 с", cue: "Лікоть до кишені, корпус не крутити", start: "6 кг × 10 на руку", harder: "пауза 2 с угорі, опускання 3–4 с" },
    { name: "Румунська тяга з гантелями", sets: 3, reps: "8–12", rest: "2 хв", cue: "Таз назад, спина рівна", start: "2 × 10 кг × 10", harder: "на одній нозі, рука біля стіни для балансу" },
    { name: "Планка", sets: 3, reps: "25–60 с", rest: "60 с", cue: "Поперек не провисає", start: "25–30 с" },
    { name: "Підйоми на носки стоячи", sets: 2, reps: "15–20", rest: "45 с", cue: "Пауза 1 с угорі", start: "своя вага × 15" },
  ],
  B: [
    { name: "Болгарські присідання", sets: 3, reps: "6–12", per: "на ногу", rest: "90 с", cue: "Задня нога на дивані, опора на передню", start: "без ваги × 6–7 на ногу", next: "2 × 3 кг, коли вийде 3 × 12 без ваги", harder: "пауза 2 с внизу" },
    { name: "Жим гантелей над головою стоячи", sets: 3, reps: "8–12", rest: "2 хв", cue: "Ребра вниз, не прогинатися", start: "2 × 5 кг × 8" },
    { name: "Тяга двох гантелей у нахилі", sets: 3, reps: "8–12", rest: "2 хв", cue: "Пауза 1 с угорі", start: "2 × 6 кг × 10", harder: "опускання 3–4 с, до 20 повторів" },
    { name: "Жим гантелей лежачи на підлозі", sets: 3, reps: "8–12", rest: "90 с", cue: "Плечі притиснуті, лікті мʼяко торкаються підлоги", start: "2 × 8 кг × 10", harder: "віджимання з ногами на стільці, потім з рюкзаком" },
    { name: "Сідничний міст на одній нозі", sets: 3, reps: "10–15", per: "на ногу", rest: "60 с", cue: "Пауза 1 с угорі", start: "своя вага × 10 на ногу" },
    { name: "Згинання на біцепс", sets: 2, reps: "10–15", rest: "60 с", cue: "Без розгойдування", start: "2 × 4 кг × 10" },
    { name: "Бокова планка", sets: 2, reps: "20–40 с", per: "на бік", rest: "45 с", cue: "Таз високо", start: "20 с на бік" },
  ],
};

/** The level test on the Friday of every control week: what to write down, the result of 2 January and the stages' goals. */
export const TEST: { name: string; note: string; start: string; goals: Partial<Record<Stage["n"], string>> }[] = [
  {
    name: "Віджимання від підлоги",
    note: "Кількість чистих повторів",
    start: "15",
    goals: { 1: "20", 2: "25", 3: "варіант, складніший на один", 4: "10 повторів у новому варіанті" },
  },
  { name: "Тяга гантелі однією рукою", note: "Вага і повтори на кожну руку", start: "5 кг × 20", goals: { 1: "8–10 кг × 12" } },
  { name: "Болгарські присідання без ваги", note: "Повтори на кожну ногу", start: "10 на ногу", goals: { 1: "15 на ногу" } },
  { name: "Планка", note: "Секунди", start: "39 с", goals: { 1: "60 с" } },
  { name: "Вага, талія, фото", note: "Зранку натще", start: "78 кг", goals: { 1: "78–79 кг", 2: "близько 79 кг", 3: "79–80 кг", 4: "80 кг" } },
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
const SKILLS = {
  lsit: "Куточок з підібраними колінами, 3 × 10–15 с: руки на підлозі або стільцях, що не ковзають",
  handstand: "Стійка на руках біля стіни, 3 × 20–30 с: почни з ходьби ногами вгору по стіні, обличчям до неї; спершу навчися спокійно спускатися",
};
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
  /** An optional skill for 5–7 minutes after the workout, twice a week from stage 2. */
  skill: string;
};

/** The workout of a day, or null on a day without one. */
export function workoutOn(day: string): Workout | null {
  const slot = [0, 2, 4].indexOf(weekday(day)); // Monday, Wednesday, Friday
  const st = STAGES.find((s) => s.from <= day && day <= s.to);
  if (slot < 0 || !st) return null;
  const since = (iso: string) => Math.floor((Date.parse(day) - Date.parse(iso)) / (7 * 86_400_000));
  const week = since(st.from) + 1;
  const control = day >= st.control;
  if (control && slot === 2) return { day, stage: st, week, kind: "test", exercises: [], skill: "", note: "Замість тренування — тест. Між вправами 3 хв; зупиняйся, коли ламається техніка." };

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
        : st.n === 3
          ? "Навіть складніший варіант дається легко — роби 8–12 повторів і сповільни опускання."
          : "";
  // Monday and Friday: twice a week, with a workout between to recover. None in a control week.
  const skill = control || slot === 1 || st.n === 1 ? "" : st.n === 2 ? SKILLS.lsit : SKILLS.handstand;
  return { day, stage: st, week, kind: letter, exercises, note, skill };
}

/** What a cardio day asks for, from each date on. The runs are the Sport roadmap's (sport.ts), put on their days. */
const CARDIO: { from: string; text: string; long?: string }[] = [
  { from: START, text: "Швидка ходьба, велосипед або біг підтюпцем" },
  { from: "2027-04-06", text: "Біг: 8 × (60 с біг / 90 с ходьба), потім 90 с / 90 с" },
  { from: "2027-04-27", text: "Біг: 3–5 хв бігу, 2–3 хв ходьби, разом 25 хв" },
  { from: "2027-05-18", text: "Біг без зупинок, 25 → 30 хв" },
  { from: "2027-07-01", text: "Легка пробіжка 30–40 хв", long: "Довга пробіжка: 6 → 10 км, +1 км на тиждень, кожен четвертий тиждень коротша" },
  { from: "2027-10-01", text: "Легка пробіжка 30–40 хв" },
  { from: "2027-11-01", text: "Під дахом: доріжка або велотренажер; надворі — коли погода дозволяє" },
];

/** What the cardio of a day is; Saturday has the long run while there is one. */
export function cardioOn(day: string): string {
  const phase = CARDIO.findLast((c) => c.from <= day) ?? CARDIO[0];
  return weekday(day) === 5 ? (phase.long ?? phase.text) : phase.text;
}

/**
 * A month of the programme for the year plan: every workout by its day, and the ids it is ticked from. `need` is how
 * many make the month done: five of six, as the stages' own goal is 30 workouts of 36.
 */
export function monthWorkouts(mm: string): { name: string; hint: string; last: string; ids: string[]; need: number } {
  const days: Workout[] = [];
  for (let d = `2027-${mm}-01`; d.startsWith(`2027-${mm}`); d = addDays(d, 1)) {
    const w = workoutOn(d);
    if (w) days.push(w);
  }
  const on = (kind: Workout["kind"]) => days.filter((w) => w.kind === kind).map((w) => `${w.day.slice(8)}.${mm}`);
  const workouts = days.filter((w) => w.kind !== "test");
  const stages = [...new Set(workouts.map((w) => w.stage))].map((s) => `етап ${s.n} «${s.title}», запас ${s.reserve}`);
  const test = on("test");
  const hint = [
    `Силові пн/ср/пт: ${stages.join("; ")}`,
    `А: ${on("A").join(", ")}`,
    `Б: ${on("B").join(", ")}`,
    ...(test.length ? [`Тест рівня: ${test.join(", ")}`] : []),
    `Кардіо вт і сб: ${cardioOn(`2027-${mm}-28`).replace(/^./, (c) => c.toLowerCase())}`,
    "Чт і нд — відпочинок",
  ].join(". ");
  return {
    name: `Спорт: ${workouts.length} силових за місяць`,
    hint,
    last: days[days.length - 1].day,
    ids: workouts.map((w) => workoutId(w.day)),
    need: Math.round((workouts.length * 5) / 6),
  };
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

/** What to know about an exercise's weight now: where to start, then the next step, then the harder variant. */
export function weightHint(w: Workout, e: Exercise): string {
  if (w.stage.n === 1 && w.week <= 2) return `Старт: ${e.start}`;
  if (w.stage.n >= 3) return e.harder ? `Складніше: ${e.harder}` : "";
  return e.next ? `Далі: ${e.next}` : "";
}

/** A workout in one line, for the assistant. */
export const workoutLine = (w: Workout) =>
  `${w.day}: ${workoutTitle(w)} (етап ${w.stage.n} «${w.stage.title}», тиждень ${w.week}) — ` +
  (w.kind === "test" ? TEST.map((x) => x.name + (x.goals[w.stage.n] ? ` (ціль ${x.goals[w.stage.n]})` : "")) : w.exercises.map((e) => `${e.name} ${volume(e)}${w.stage.n === 1 && w.week <= 2 ? ` (старт ${e.start})` : ""}`)).join("; ") +
  `. ${w.kind === "test" ? "" : `Запас до відмови: ${w.stage.reserve}. `}${w.note}`;
