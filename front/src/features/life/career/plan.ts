/**
 * The weekly plan for a job in the Netherlands, from Monday 04.01.2027. It first started on 23.11.2026 and was moved to
 * the new year as a whole, so the holiday weeks are no longer part of it; what was ticked by then stays ticked. Ticks
 * are stored by item id (back/app/career/router.py), so ids must never change once used. The move itself isn't planned
 * here: it is planned once there is an offer.
 *
 * Learning follows the roadmaps in Roadmaps: AI learning until 28.03 (features/life/roadmaps/learning.ts), then Fullstack,
 * Node.js and NestJS, to mid-October (fullstack.ts). The plan's original PDF had Node.js in weeks 1–4; its learning
 * items were moved to match.
 */

export type PlanItem = { id: string; text: string };
export type PlanGroup = { title: string; items: PlanItem[] };

export type Checkpoint = {
  date: string;
  /** Applications sent by then, as planned. */
  applications: [number, number];
  /** Recruiter calls by then, as planned (when the plan says). */
  calls?: [number, number];
  text: string;
};

export type PlanWeek = {
  id: string;
  label: string;
  phase: 1 | 2 | 3;
  from: string;
  to: string;
  goal: string;
  /** Applications to send each calendar week of it. */
  applications: [number, number];
  /** The holidays: lighter rhythm, no messages or mock interviews asked. */
  light?: boolean;
  groups: PlanGroup[];
  checkpoint?: Checkpoint;
};

export const PLAN_TITLE = "План по тижнях: робота в Нідерландах";
/**
 * The job search's target and dates: written here once. Roadmaps → Year plan, its month outcomes and the week review
 * read them from here, so a change to the plan moves them too.
 */
export const OFFER = {
  role: "Senior Frontend / Product Engineer",
  /** Base salary, € gross a month. */
  base: 6500,
  /** The median day an offer comes by, as planned. */
  expected: "2027-03-22",
  /** Without an offer by this day, the search widens (NO_OFFER). */
  widenBy: "2027-03-28",
};

/** 6500 → "6,500". */
export const euros = (n: number) => n.toLocaleString("en-US");
/** "2027-03-22" → "22.03". */
export const ddmm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;

export const PLAN_GOAL = `Офер ${OFFER.role} від компанії-спонсора з базою від €${euros(OFFER.base)} брутто на місяць`;

export const PHASES: Record<number, { title: string }> = {
  1: { title: "Фаза 1. Запуск" },
  2: { title: "Фаза 2. Друга хвиля" },
  3: { title: "Фаза 3. Основний бій" },
};

/** The rhythm of every week (a week marked `light` asks for less). `key` ties a row to what the page counts. */
export const WEEKLY_BASE: { key: "applications" | "messages" | "learning" | "mock" | "funnel"; what: string; target: string; how: string }[] = [
  { key: "applications", what: "Цільові подачі", target: "8–10", how: "Тільки компанії з реєстру IND. 5–7 ключових слів вакансії в CV. Лист до 150 слів." },
  { key: "messages", what: "Повідомлення людям", target: "5", how: "Реферали від знайомих, 15-хвилинні розмови з незнайомими, follow-up після подачі." },
  { key: "learning", what: "Навчання", target: "5–7 год", how: "За планом тижня. Щодня по 45 хвилин краще, ніж 5 годин у неділю." },
  { key: "mock", what: "Mock-інтерв'ю англійською", target: "1", how: "Зі мною, з другом або на Pramp. Чергуємо: behavioral, live coding, system design." },
  { key: "funnel", what: "П'ятниця: воронка", target: "15 хв", how: "Оновити таблицю подач, порахувати конверсії, надіслати мені цифри." },
];

const g = (title: string, items: [string, string][]): PlanGroup => ({ title, items: items.map(([id, text]) => ({ id, text })) });

export const PLAN: PlanWeek[] = [
  {
    id: "w1", label: "Тиждень 1", phase: 1, from: "2027-01-04", to: "2027-01-10", applications: [5, 5],
    goal: "Все готово до масових подач + перші 5 подач",
    groups: [
      g("Пошук", [
        ["w1-linkedin", "LinkedIn: headline, About як summary з CV, дата Autodoc Aug 2026, Open to Work лише для рекрутерів"],
        ["w1-readme", "Новий README на GitHub, закріпити 2–3 репозиторії"],
        ["w1-table", "Таблиця подач: компанія, дата, канал, етап, зарплата, спонсорство"],
        ["w1-companies", "Список 40 компаній у хвилях A/B/C, кожну перевірити в реєстрі IND і на Levels.fyi"],
        ["w1-people", "Знайти 20 людей для рефералів у компаніях хвилі B"],
        ["w1-wave-a", "5 подач хвилі A (розігрів)"],
      ]),
      g("Навчання і підготовка", [
        ["w1-pitch", "Записати pitch на 60 секунд, вимовити вголос 5 разів"],
        ["w1-llm", "AI: основи LLM — токени і контекст, параметри генерації"],
        ["w1-platform", "Курс Claude Academy: Claude Platform 101 (1,5 год)"],
      ]),
      g("Документи", [
        ["w1-passports", "Термін дії паспортів у вас обох (віза HSM видається не довше, ніж діє паспорт)"],
        ["w1-reserve", "Лише якщо паспорт спливає раніше ніж за 2–3 роки: оновити дані в Резерв+ і замінити паспорт до оферу"],
        ["w1-partner", "Почати збирати докази спільного проживання з партнером"],
      ]),
    ],
  },
  {
    id: "w2", label: "Тиждень 2", phase: 1, from: "2027-01-11", to: "2027-01-17", applications: [10, 10],
    goal: "Повний ритм — 10 подач, 5 повідомлень",
    groups: [
      g("Пошук", [
        ["w2-wave-a", "Решта хвилі A + перші 5 компаній хвилі B"],
        ["w2-referrals", "Перші реферальні запити (знайомим — одразу)"],
        ["w2-calls", "Перші дзвінки рекрутерів: зарплата і спонсорство на першому дзвінку"],
      ]),
      g("Навчання і підготовка", [
        ["w2-star", "STAR-історії 1–3: returns-платформа, Constanta UI, конфлікт"],
        ["w2-mock", "Mock #1: behavioral"],
        ["w2-stream", "AI: prompt engineering і вибір моделі"],
      ]),
    ],
  },
  {
    id: "w3", label: "Тиждень 3", phase: 1, from: "2027-01-18", to: "2027-01-24", applications: [10, 12],
    goal: "Найсильніший тиждень: максимум подач хвилі B",
    groups: [
      g("Пошук", [
        ["w3-wave-b", "10–12 подач хвилі B"],
        ["w3-referrals", "Усі реферальні запити по хвилі B надіслати до 24.01"],
        ["w3-followup", "Follow-up усім рекрутерам без відповіді"],
      ]),
      g("Навчання і підготовка", [
        ["w3-star", "STAR-історії 4–5: менторинг, провал"],
        ["w3-mock", "Mock #2: live coding"],
        ["w3-tools", "AI: structured output і обмеження LLM"],
        ["w3-course", "Курс Claude Academy: Tool use with the Messages API (1,5 год)"],
      ]),
    ],
  },
  {
    id: "w4", label: "Тиждень 4", phase: 1, from: "2027-01-25", to: "2027-01-31", applications: [8, 8],
    goal: "Провести перші співбесіди і мати процеси в роботі на лютий",
    groups: [
      g("Пошук", [
        ["w4-apply", "8 подач (B + перші з C, якщо почуваєтесь у формі)"],
        ["w4-next", "Попросити рекрутерів назвати наступні етапи на лютий"],
      ]),
      g("Навчання і підготовка", [
        ["w4-mock", "Mock #3: frontend system design (news feed)"],
        ["w4-rag", "AI у продукті: Claude API / Anthropic SDK у своєму проєкті, streaming у UI"],
      ]),
    ],
    checkpoint: {
      date: "2027-01-31",
      applications: [30, 35],
      calls: [3, 5],
      text: "Контрольна точка 1 (31.01): ~30–35 подач, 3–5 дзвінків рекрутерів. Якщо дзвінків 0–1 — переглядаємо CV і список компаній.",
    },
  },
  {
    id: "w5", label: "Тижні 5–6", phase: 2, from: "2027-02-01", to: "2027-02-14", applications: [8, 10],
    goal: "Друга хвиля подач і перші технічні етапи",
    groups: [
      g("Пошук", [
        ["w5-apply", "8–10 подач на тиждень: хвиля C і нові вакансії"],
        ["w5-reply", "Відповідати рекрутерам у день листа"],
      ]),
      g("Навчання і підготовка", [
        ["w5-mcp", "Курс Claude Academy: Build an MCP server (2,5 год)"],
        ["w5-ai", "AI у продукті: Vercel AI SDK і tool calling"],
        ["w5-node", "Перша AI-фіча у своєму проєкті (tool calling)"],
      ]),
    ],
  },
  {
    id: "w7", label: "Тиждень 7", phase: 3, from: "2027-02-15", to: "2027-02-21", applications: [10, 10],
    goal: "Усі процеси в русі",
    groups: [
      g("Пошук", [
        ["w7-followup", "Follow-up усім процесам і рекрутерам без відповіді"],
        ["w7-apply", "10 подач: залишок B + хвиля C (Adyen, Booking, Uber, Stripe)"],
      ]),
      g("Навчання і підготовка", [
        ["w7-mock", "Mock #4: behavioral, «why Netherlands», «what are you doing now»"],
        ["w7-ai", "AI у продукті: агентний цикл, MCP, UX для AI"],
        ["w7-context", "Курс Claude Academy: Give Claude the right context (2 год)"],
        ["w7-http", "AI-фіча: виміряти час відповіді, вартість, обробку помилок"],
      ]),
    ],
  },
  {
    id: "w8", label: "Тиждень 8", phase: 3, from: "2027-02-22", to: "2027-02-28", applications: [8, 10],
    goal: "Технічні етапи без провалів",
    groups: [
      g("Пошук", [
        ["w8-apply", "8–10 подач, нові вакансії"],
        ["w8-notes", "Після кожної співбесіди — 10 хвилин нотаток і розбір зі мною"],
      ]),
      g("Навчання і підготовка", [
        ["w8-mock", "Mock #5: system design (autocomplete або design system для багатьох команд)"],
        ["w8-badges", "Бейджі Claude Academy в LinkedIn; бонус — курс Claude Code in action (1 год)"],
        ["w8-db", "RAG: embeddings і chunking"],
      ]),
    ],
  },
  {
    id: "w9", label: "Тиждень 9", phase: 3, from: "2027-03-01", to: "2027-03-07", applications: [8, 8],
    goal: "Вийти на фінальні етапи",
    groups: [
      g("Пошук", [
        ["w9-apply", "8 подач, нові реферальні запити"],
        ["w9-wider", "Розширити список: Ейндговен, Роттердам, remote → relocation"],
      ]),
      g("Навчання і підготовка", [
        ["w9-questions", "Підготувати питання до компаній для фіналів"],
        ["w9-tests", "RAG: pgvector, retrieval і цитування джерел"],
        ["w9-deploy", "Деплой Next.js-проєкту з AI-фічею: CI, Sentry"],
      ]),
    ],
    checkpoint: {
      date: "2027-03-07",
      applications: [65, 70],
      text: "Контрольна точка 2 (07.03): ~65–70 подач. Якщо відгук нижче 1 з 10 — міняємо CV і канали. Якщо дзвінки є, а технічних етапів немає — переписуємо pitch.",
    },
  },
  {
    id: "w10", label: "Тиждень 10", phase: 3, from: "2027-03-08", to: "2027-03-14", applications: [8, 8],
    goal: "2–3 процеси у фіналі одночасно",
    groups: [
      g("Пошук", [
        ["w10-apply", "8 подач — не зупинятися, поки немає підписаного оферу"],
        ["w10-sync", "Синхронізувати процеси: якщо одна компанія швидша, попросити інших прискоритись"],
      ]),
      g("Навчання і підготовка", [
        ["w10-evals", "Курс Claude Academy: Introduction to evals (1 год), бейдж у LinkedIn"],
        ["w10-checklist", "Розібрати чекліст оферу"],
        ["w10-cv", "Якість AI: evals, вартість і затримка, prompt injection"],
      ]),
    ],
  },
  {
    id: "w11", label: "Тижні 11–12", phase: 3, from: "2027-03-15", to: "2027-03-28", applications: [8, 8],
    goal: `Офер і переговори (медіанна дата оферу — ~${ddmm(OFFER.expected)})`,
    groups: [
      g("Офер", [
        ["w11-wait", "Не приймати одразу: «Can I have a few days to review it with my partner?»"],
        ["w11-others", "Згадати інші процеси, якщо є"],
        ["w11-tell", "Сказати іншим компаніям, що маєте офер, і попросити рішення"],
      ]),
      g("Чекліст оферу (письмово)", [
        ["offer-base", "Фіксована база вище порогу HSM 2027"],
        ["offer-hsm", "HSM для вас і партнера, оплата візи"],
        ["offer-ruling", "Заявка на 30%/27% ruling"],
        ["offer-relocation", "Relocation package + тимчасове житло на 1–2 місяці"],
      ]),
    ],
  },
];

/** The day the search widens without an offer, as the page shows it. */
export const NO_OFFER_BY = ddmm(OFFER.widenBy);

export const NO_OFFER: string[] = [
  "Це нормально: базовий шанс на цю дату ~50%. Не змінюємо стратегію, змінюємо слабкий етап воронки.",
  "Розбираємо всі відмови і фідбек, підтягуємо слабкий тип співбесіди.",
  "Розширюємо коло: frontend-leaning fullstack, product engineer, Ейндговен і Роттердам, remote у NL-компанії з переїздом пізніше.",
  "Продовжуємо ритм до 92% шансу (~середина червня 2027).",
];

/** The plan's week for a day; before the start, the first; after the end, the last. */
export function weekFor(day: string): { week: PlanWeek; state: "before" | "during" | "after" } {
  if (day < PLAN[0].from) return { week: PLAN[0], state: "before" };
  const during = PLAN.find((w) => w.from <= day && day <= w.to);
  if (during) return { week: during, state: "during" };
  const next = PLAN.find((w) => w.from > day);
  return next ? { week: next, state: "before" } : { week: PLAN[PLAN.length - 1], state: "after" };
}

/** The Monday of a day's calendar week (ISO days, UTC). */
export function mondayOf(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** A checkpoint of the plan by its number, 1 or 2. */
export function checkpoint(n: 1 | 2): Checkpoint {
  return PLAN.filter((w) => w.checkpoint).map((w) => w.checkpoint!)[n - 1]!;
}

/** "30–35", or "8" when both ends are the same. */
export const range = ([a, b]: [number, number]) => (a === b ? String(a) : `${a}–${b}`);

/**
 * The weekly plan's steps that have a day of their own, for the roadmaps' calendar and Home. Left out is what is on
 * the calendar already (applications and mock interviews are in the weekly rhythm, AI topics in AI learning) and what
 * waits for something to happen: an answer, an interview, an offer.
 */
const STEP_DAYS: Record<string, string> = {
  "w1-linkedin": "2027-01-04",
  "w1-table": "2027-01-04",
  "w1-readme": "2027-01-05",
  "w1-companies": "2027-01-05",
  "w1-people": "2027-01-06",
  "w1-pitch": "2027-01-07",
  "w1-passports": "2027-01-08",
  "w1-partner": "2027-01-09",
  "w2-referrals": "2027-01-12",
  "w2-star": "2027-01-14",
  "w3-referrals": "2027-01-19",
  "w3-star": "2027-01-21",
  "w3-followup": "2027-01-22",
  "w4-next": "2027-01-28",
  "w7-followup": "2027-02-16",
  "w9-wider": "2027-03-02",
  "w9-questions": "2027-03-04",
  "w9-deploy": "2027-03-06",
  "w10-checklist": "2027-03-11",
};

export const stepDay = (id: string): string => STEP_DAYS[id] ?? "";

/** Each week's steps on their days: what the calendar shows on one. */
export const stepsOn = (day: string): PlanItem[] => PLAN.flatMap((w) => w.groups.flatMap((x) => x.items)).filter((i) => stepDay(i.id) === day);
