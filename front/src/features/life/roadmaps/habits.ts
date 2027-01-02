/**
 * The habits the roadmaps repeat every week or every day ("3 workouts a week", "an evening without phones"), for the
 * Sunday review. As items they are ticked once, though they are kept all along; the review asks each Sunday whether
 * each one held that week, and one missed two weeks running is called out: never miss twice. The roadmaps start on
 * 1 January, but the habits are spread over the first two weeks rather than all put on a holiday: sleep and water on
 * 1 January (nothing to prepare, so Sunday 3 January already reviews them), workouts, Romanian, fast food and the job
 * search on Monday 4 January, cooking at home on Monday 11 January, once the kitchen has its first things. Ids are kept
 * forever, like the roadmaps' (the marks are stored by them).
 *
 * The strength workouts have days of their own (training.ts). The rest keeps clear of them: cardio goes on Tuesday and
 * Saturday, and what needs an evening on the days between.
 */

import { weekday } from "@/features/life/roadmaps/schedule";
import { cardioOn } from "@/features/life/roadmaps/training";
import { PLAN } from "@/features/life/career/plan";

export type Habit = {
  id: string;
  name: string;
  area: string;
  from: string;
  to: string;
  /** For a habit you set time aside for: its weekdays (0 is Monday) and what one of them is. The calendar and Home show
   *  it on those days, to tick; the ones kept all day long (sleep, water) are only in the review. */
  on?: { days: number[]; name: string; note?: string; /** A note that changes over the year. */ noteOn?: (day: string) => string };
};

/** The roadmaps' first day. A habit started on it is reviewed on Sunday 3 January, three days in. */
export const YEAR_START = "2027-01-01";
/** The first Monday: most of January's habits start on it, with Career's first week. */
const FIRST_MONDAY = "2027-01-04";

const habit = (id: string, name: string, area: string, from: string, to: string, on?: Habit["on"]): Habit => ({ id, name, area, from, to, on });
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const WORKDAYS = [0, 1, 2, 3, 4];

export const HABITS: Habit[] = [
  habit("train", "3 силові тренування (2 — тиждень зараховано)", "sport", FIRST_MONDAY, "2027-12-31"),
  // The two days between: a walk or a bike at first, runs from April, indoors in winter.
  habit("cardio", "2 кардіо по 30–40 хв: ходьба, велосипед або біг", "sport", FIRST_MONDAY, "2027-12-31", { days: [1, 5], name: "Кардіо 30–40 хв", noteOn: cardioOn }),
  habit("bar", "Вуличний турнік раз на тиждень", "sport", "2027-05-01", "2027-08-31", { days: [5], name: "Турнік надворі", note: "3 підходи: вис 20–30 с і негативні підтягування 3–5, опускатися 5 с" }),
  habit("weigh", "Зважування 3 ранки, середнє за тиждень", "sport", "2027-01-04", "2027-12-31", { days: [0, 2, 4], name: "Зважитись зранку натще", note: "Порівнюй середні за тиждень, а не окремі дні" }),
  habit("mobility", "Мобільність 10 хв щодня", "sport", "2027-03-01", "2027-12-31"),
  habit("steps", "8 000 кроків щодня", "sport", "2027-11-01", "2027-12-31"),
  habit("fastfood", "Фастфуд не більше разу, без солодкої води", "sport", FIRST_MONDAY, "2027-12-31"),
  habit("water", "Вода 2 л щодня", "health", YEAR_START, "2027-12-31"),
  habit("sleep", "Режим сну 23/24:00 – 08/09:00", "life", YEAR_START, "2027-12-31"),
  habit("screen", "Ліміт екранного часу", "life", "2027-02-01", "2027-12-31"),
  habit("skin", "Шкіра: рутина і SPF щоранку", "health", "2027-02-01", "2027-12-31"),
  habit("apply", "8–10 цільових подач (доки немає оферу)", "nl", "2027-01-04", "2027-12-31", { days: WORKDAYS, name: "1–2 цільові подачі", note: "Доки немає оферу. Лише компанії з реєстру IND, 5–7 ключових слів вакансії в CV, лист до 150 слів" }),
  habit("messages", "5 повідомлень людям (доки немає оферу)", "nl", "2027-01-04", "2027-12-31", { days: [1, 3], name: "2–3 повідомлення людям", note: "Реферали від знайомих, 15-хвилинні розмови, follow-up після подачі" }),
  habit("mock", "Mock-інтервʼю англійською, відповіді на запис", "nl", PLAN[1].from, "2027-06-30", { days: [2], name: "Mock-інтервʼю англійською", note: "По черзі: behavioral, live coding, system design. Відповіді на запис: переслухати і сказати коротше" }),
  habit("funnel", "Пʼятниця: воронка подач (15 хв)", "nl", "2027-01-04", "2027-12-31", { days: [4], name: "Воронка подач, 15 хв", note: "Оновити таблицю, порахувати конверсії" }),
  habit("drive", "Водіння в місті", "mind", FIRST_MONDAY, "2027-06-30", { days: [6], name: "Водіння в місті" }),
  habit("ro-daily", "Румунська 20 хв щодня (10 у травні)", "ro", FIRST_MONDAY, "2027-06-30", { days: EVERY_DAY, name: "Румунська 20 хв", note: "Застосунок або колода; у травні 10 хв" }),
  habit("ro-talk", "Розмова румунською", "ro", "2027-02-01", "2027-06-30", { days: [3], name: "Розмова румунською", note: "Одна тема на тиждень, наперед 5–10 фраз до неї" }),
  // Cooking at home is a habit from the second week of January, from the base (omelet, pasta, grains), then from the
  // dishes learnt; June raises it to 4–5 evenings.
  habit("cook", "Готувати вдома 3+ рази", "cook", "2027-01-11", "2027-05-31", { days: [1, 3, 6], name: "Вечеря вдома", note: "З того, що вже вмієш: омлет, паста, гречка, запечені овочі" }),
  habit("dish", "Нова страва", "cook", "2027-02-01", "2027-03-31", { days: [5], name: "Нова страва" }),
  habit("home-cook", "Вдома 4–5 вечер", "cook", "2027-06-01", "2027-12-31", { days: [1, 3, 5, 6], name: "Вечеря вдома" }),
  habit("nophone", "Вечір без телефонів", "love", FIRST_MONDAY, "2027-12-31", { days: [4], name: "Вечір без телефонів" }),
  habit("dog-work", "Олівер: 3 заняття з навантаженням", "dog", "2027-04-01", "2027-12-31", { days: [0, 3, 5], name: "Олівер: заняття 10–15 хв", note: "Нюхова робота, пошук, команди — замість прогулянки без завдання" }),
  habit("think", "Рішення тижня: аргументи проти і джерела", "mind", "2027-10-01", "2027-12-31", { days: [6], name: "Рішення тижня письмово", note: "Факти, аргументи проти, що змінило б думку" }),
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

/** The slug the rhythm's ticks are kept under, among the roadmaps' progress. */
export const RHYTHM = "rhythm";

/** The habits with a turn on a day. */
export const rhythmOn = (day: string) => HABITS.filter((h) => h.on?.days.includes(weekday(day)) && h.from <= day && day <= h.to);

/** What a habit done on a day is stored under. */
export const rhythmId = (h: Habit, day: string) => `${h.id}-${day}`;
