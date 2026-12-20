/**
 * The habits the roadmaps repeat every week or every day ("3 workouts a week", "an evening without phones"), for the
 * Sunday review. As items they are ticked once, though they are kept all along; the review asks each Sunday whether
 * each one held that week, and one missed two weeks running is called out: never miss twice. They start with the plan
 * on Monday 4 January (1–3 January are holidays), so the week ending on 3 January has no review. Ids are kept forever,
 * like the roadmaps' (the marks are stored by them).
 */

import { PLAN } from "@/features/life/career/plan";

export type Habit = { id: string; name: string; area: string; from: string; to: string };

const habit = (id: string, name: string, area: string, from: string, to: string): Habit => ({ id, name, area, from, to });

export const HABITS: Habit[] = [
  habit("train", "3 тренування (2 — тиждень зараховано)", "sport", "2027-01-04", "2027-12-31"),
  habit("weigh", "Зважування в понеділок", "sport", "2027-01-04", "2027-12-31"),
  habit("mobility", "Мобільність 10 хв щодня", "sport", "2027-02-01", "2027-12-31"),
  habit("run", "2 пробіжки", "sport", "2027-04-01", "2027-10-31"),
  habit("cardio", "2 кардіо під дахом", "sport", "2027-11-01", "2027-12-31"),
  habit("steps", "8 000 кроків щодня", "sport", "2027-11-01", "2027-12-31"),
  habit("fastfood", "Фастфуд не більше разу", "sport", "2027-04-01", "2027-12-31"),
  habit("sleep", "Режим сну 23/24:00 – 08/09:00", "life", "2027-01-04", "2027-12-31"),
  habit("screen", "Ліміт екранного часу", "life", "2027-02-01", "2027-12-31"),
  habit("apply", "8–10 цільових подач (доки немає оферу)", "nl", "2027-01-04", "2027-12-31"),
  habit("messages", "5 повідомлень людям (доки немає оферу)", "nl", "2027-01-04", "2027-12-31"),
  habit("mock", "Mock-інтервʼю англійською", "nl", PLAN[1].from, "2027-06-30"),
  habit("post", "Пост у LinkedIn", "nl", "2027-01-04", "2027-12-31"),
  habit("funnel", "Пʼятниця: воронка подач (15 хв)", "nl", "2027-01-04", "2027-12-31"),
  habit("speak", "Чітка комунікація: 2 хв відповіді на запис", "mind", "2027-02-01", "2027-04-30"),
  habit("drive", "Водіння в місті", "mind", "2027-01-04", "2027-06-30"),
  habit("ro-daily", "Румунська 20 хв щодня (10 у травні)", "ro", "2027-01-04", "2027-06-30"),
  habit("ro-talk", "Розмова румунською", "ro", "2027-02-01", "2027-06-30"),
  habit("dish", "Нова страва", "cook", "2027-02-01", "2027-03-31"),
  habit("home-cook", "Вдома 4–5 вечер", "cook", "2027-06-01", "2027-12-31"),
  habit("nophone", "Вечір без телефонів", "love", "2027-01-04", "2027-12-31"),
  habit("dog-work", "Олівер: 3 заняття з навантаженням", "dog", "2027-02-01", "2027-12-31"),
  habit("think", "Рішення тижня: аргументи проти і джерела", "mind", "2027-10-01", "2027-12-31"),
];

/** Days of a week a habit must run to be reviewed in it: most of the week, so one that starts on a Friday or ends on a
 *  Wednesday isn't asked about a week it barely had. */
const MOST_OF_WEEK = 4;
const DAY_MS = 86_400_000;
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** The habits running for most of the week that ends on `sunday` (Monday to Sunday). */
export const habitsOfWeek = (sunday: string, monday: string) =>
  HABITS.filter((h) => {
    const from = h.from > monday ? h.from : monday;
    const to = h.to < sunday ? h.to : sunday;
    return from <= to && Math.round((ms(to) - ms(from)) / DAY_MS) + 1 >= MOST_OF_WEEK;
  });
