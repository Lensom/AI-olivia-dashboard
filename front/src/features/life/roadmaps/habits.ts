/**
 * The habits the roadmaps repeat every week or every day ("3 workouts a week", "an evening without phones"), for the
 * Sunday review. As items they are ticked once, though they are kept all along; the review asks each Sunday whether
 * each one held that week, and one missed two weeks running is called out: never miss twice. The roadmaps start on
 * 1 January, but the habits are spread over the first two weeks rather than all put on a holiday: sleep and water on
 * 1 January (nothing to prepare, so Sunday 3 January already reviews them), workouts, Romanian, fast food and the job
 * search on Monday 4 January, cooking at home on Monday 11 January, once the kitchen has its first things. Ids are kept
 * forever, like the roadmaps' (the marks are stored by them).
 */

import { PLAN } from "@/features/life/career/plan";

export type Habit = { id: string; name: string; area: string; from: string; to: string };

/** The roadmaps' first day. A habit started on it is reviewed on Sunday 3 January, three days in. */
export const YEAR_START = "2027-01-01";
/** The first Monday: most of January's habits start on it, with Career's first week. */
const FIRST_MONDAY = "2027-01-04";

const habit = (id: string, name: string, area: string, from: string, to: string): Habit => ({ id, name, area, from, to });

export const HABITS: Habit[] = [
  habit("train", "3 тренування (2 — тиждень зараховано)", "sport", FIRST_MONDAY, "2027-03-31"),
  // From April a run counts as a workout: two strength sessions and two runs (two cardio indoors in winter).
  habit("train4", "Сила 2 + біг або кардіо 2 (3 — тиждень зараховано)", "sport", "2027-04-01", "2027-12-31"),
  habit("weigh", "Зважування в понеділок", "sport", "2027-01-04", "2027-12-31"),
  habit("mobility", "Мобільність 10 хв щодня", "sport", "2027-03-01", "2027-12-31"),
  habit("steps", "8 000 кроків щодня", "sport", "2027-11-01", "2027-12-31"),
  habit("fastfood", "Фастфуд не більше разу, без солодкої води", "sport", FIRST_MONDAY, "2027-12-31"),
  habit("water", "Вода 2 л щодня", "health", YEAR_START, "2027-12-31"),
  habit("sleep", "Режим сну 23/24:00 – 08/09:00", "life", YEAR_START, "2027-12-31"),
  habit("screen", "Ліміт екранного часу", "life", "2027-02-01", "2027-12-31"),
  habit("skin", "Шкіра: рутина і SPF щоранку", "health", "2027-02-01", "2027-12-31"),
  habit("apply", "8–10 цільових подач (доки немає оферу)", "nl", "2027-01-04", "2027-12-31"),
  habit("messages", "5 повідомлень людям (доки немає оферу)", "nl", "2027-01-04", "2027-12-31"),
  habit("mock", "Mock-інтервʼю англійською, відповіді на запис", "nl", PLAN[1].from, "2027-06-30"),
  habit("funnel", "Пʼятниця: воронка подач (15 хв)", "nl", "2027-01-04", "2027-12-31"),
  habit("drive", "Водіння в місті", "mind", FIRST_MONDAY, "2027-06-30"),
  habit("ro-daily", "Румунська 20 хв щодня (10 у травні)", "ro", FIRST_MONDAY, "2027-06-30"),
  habit("ro-talk", "Розмова румунською", "ro", "2027-02-01", "2027-06-30"),
  // Cooking at home is a habit from the second week of January, from the base (omelet, pasta, grains), then from the
  // dishes learnt; June raises it to 4–5 evenings.
  habit("cook", "Готувати вдома 3+ рази", "cook", "2027-01-11", "2027-05-31"),
  habit("dish", "Нова страва", "cook", "2027-02-01", "2027-03-31"),
  habit("home-cook", "Вдома 4–5 вечер", "cook", "2027-06-01", "2027-12-31"),
  habit("nophone", "Вечір без телефонів", "love", FIRST_MONDAY, "2027-12-31"),
  habit("dog-work", "Олівер: 3 заняття з навантаженням", "dog", "2027-04-01", "2027-12-31"),
  habit("think", "Рішення тижня: аргументи проти і джерела", "mind", "2027-10-01", "2027-12-31"),
];

/** Days of a week a habit must run to be reviewed in it: most of the week, so one that starts on a Friday or ends on a
 *  Wednesday isn't asked about a week it barely had. */
const MOST_OF_WEEK = 4;
const DAY_MS = 86_400_000;
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/**
 * The habits running for most of the week that ends on `sunday` (Monday to Sunday). The year's first week is the
 * exception: a habit started on 1 January is reviewed on 3 January, three days in, so the start is counted at once.
 */
export const habitsOfWeek = (sunday: string, monday: string) =>
  HABITS.filter((h) => {
    const from = h.from > monday ? h.from : monday;
    const to = h.to < sunday ? h.to : sunday;
    if (from > to) return false;
    if (h.from === YEAR_START && from === YEAR_START) return true;
    return Math.round((ms(to) - ms(from)) / DAY_MS) + 1 >= MOST_OF_WEEK;
  });
