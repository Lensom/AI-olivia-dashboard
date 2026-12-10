/**
 * The habits the roadmaps repeat every week or every day ("3 workouts a week", "an evening without phones"), for the
 * Sunday review. As items they are ticked once, though they are kept all along; the review asks each Sunday whether
 * each one held that week, and one missed two weeks running is called out: never miss twice. Ids are kept forever,
 * like the roadmaps' (the marks are stored by them).
 */

export type Habit = { id: string; name: string; area: string; from: string; to: string };

const habit = (id: string, name: string, area: string, from: string, to: string): Habit => ({ id, name, area, from, to });

export const HABITS: Habit[] = [
  habit("train", "3 тренування (2 — тиждень зараховано)", "sport", "2027-01-01", "2027-12-31"),
  habit("weigh", "Зважування в понеділок", "sport", "2027-01-01", "2027-12-31"),
  habit("mobility", "Мобільність 10 хв щодня", "sport", "2027-02-01", "2027-12-31"),
  habit("run", "2 пробіжки", "sport", "2027-04-01", "2027-10-31"),
  habit("fastfood", "Фастфуд не більше разу", "sport", "2027-04-01", "2027-12-31"),
  habit("sleep", "Режим сну 23/24:00 – 08/09:00", "life", "2027-01-01", "2027-12-31"),
  habit("screen", "Ліміт екранного часу", "life", "2027-02-01", "2027-12-31"),
  habit("apply", "10+ відгуків на вакансії", "nl", "2027-01-01", "2027-03-31"),
  habit("speak", "Мовлення: 2 хв відповіді на запис", "mind", "2027-02-01", "2027-04-30"),
  habit("drive", "Водіння в місті", "mind", "2027-01-01", "2027-06-30"),
  habit("ro-daily", "Румунська 20 хв щодня (10 у травні)", "ro", "2027-01-01", "2027-06-30"),
  habit("ro-talk", "Розмова румунською", "ro", "2027-02-01", "2027-06-30"),
  habit("dish", "Нова страва", "cook", "2027-02-01", "2027-03-31"),
  habit("home-cook", "Вдома 4–5 вечер", "cook", "2027-06-01", "2027-12-31"),
  habit("nophone", "Вечір без телефонів", "love", "2027-01-01", "2027-12-31"),
];

/** The habits running in the week that ends on `sunday` (Monday to Sunday). */
export const habitsOfWeek = (sunday: string, monday: string) => HABITS.filter((h) => h.from <= sunday && h.to >= monday);
