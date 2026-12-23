/**
 * The year 2027 month by month, as it was in Plans (where it was an editable roadmap until it moved here): a topic per
 * month, items tagged with the area of life they belong to, in four stages. Purchases and trips are bonuses: the
 * rest is the plan. The job search runs every month until there is an offer, and nothing of the move (housing, papers,
 * selling the car) is planned before that: it is added once the offer is there. Its milestones and rhythm come from
 * Career → Weekly plan (features/life/career/plan.ts), whose weeks hold the detailed tasks. Ids are kept forever (see types.ts).
 */

import { checkpoint, ddmm, euros, NO_OFFER, OFFER, PLAN, range } from "@/features/life/career/plan";
import { AREAS } from "@/features/life/roadmaps/areas";
import { COOKING } from "@/features/life/roadmaps/cooking";
import { FULLSTACK } from "@/features/life/roadmaps/fullstack";
import { LEARNING } from "@/features/life/roadmaps/learning";
import { ROMANIAN } from "@/features/life/roadmaps/romanian";
import { SPORT } from "@/features/life/roadmaps/sport";
import { dated, follow, item, look, type RoadmapDef } from "@/features/life/roadmaps/types";

const STAGE = {
  1: look("amber", "1 етап: пошук і база"),
  2: look("blue", "2 етап: пошук до оферу"),
  3: look("emerald", "3 етап: ритм"),
  4: look("violet", "4 етап: вау і закриття року"),
};

const LAST_DAY = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const month = (n: number, stage: keyof typeof STAGE, title: string, why: string, items: ReturnType<typeof item>[]) => {
  const mm = String(n).padStart(2, "0");
  const to = `2027-${mm}-${LAST_DAY[n - 1]}`;
  // Every month starts on its first day, January too: the roadmaps start on 1 January. Not everything starts on it:
  // January's starts are spread over its first two weeks, and the job search keeps Career's weeks from Monday 4 January.
  const from = `2027-${mm}-01`;
  // The month itself is the label before the title and the number on the dot; "when" is left for anything extra.
  // In the calendar the month's goals start in its first two weeks, and its review takes the last day.
  return {
    key: `m${n}`,
    title,
    look: STAGE[stage],
    when: "",
    mark: String(n),
    from,
    to,
    why,
    ongoing: true,
    items: items.map((i) => (i.tag === "review" && !i.on ? { ...i, on: to } : i)),
  };
};

// The job search's target, dates and checkpoints come from Career → Weekly plan (career/plan.ts), not written here twice.
const CP1 = checkpoint(1);
const CP2 = checkpoint(2);
const START = PLAN[0].from;

const review = (id: string) => item(id, "Огляд місяця", "15 хв: що вийшло, що перенести", 1, "review");

export const PLANS_2027: RoadmapDef = {
  slug: "plans-2027",
  label: "Year plan",
  lead: `Головна ціль року: офер ${OFFER.role} від компанії-спонсора в Нідерландах, база від ${euros(OFFER.base)} € gross. Щотижневі задачі — у Career → Weekly plan, тут лише віхи. Поки немає оферу, головне в кожному місяці — пошук: відгуки, інтервʼю, розбір відмов. Переїзд наперед не плануємо: житло, документи і переїзд зʼявляться в плані, коли буде офер. Решта пунктів — підтримка малими кроками, більшість на кілька хвилин; завалює — переносиш їх, а не пошук. Гроші: подушка → інвестиції. Щонеділі — огляд тижня в календарі: які звички втримав і що перенести; невиконане переносиш, а не кидаєш; ніколи не пропускай двічі.`,
  finish: "Новий рівень: робота в Нідерландах, звички, фінансова дисципліна. Ніколи не пропускай двічі. Невиконане переноситься, а не кидається.",
  tags: AREAS,
  topics: [
    month(1, 1, "Старт без перевантаження", "Перший етап: пошук і база. Роудмеп стартує 01.01, а старти розкладені на перші два тижні: 01.01 — сон і вода, 1–3.01 — заміри, розклад і налаштування; з понеділка 04.01 — пошук роботи, тренування, румунська, фастфуд ≤ 1 раз і AI-навчання; з 11.01 — готування вдома 3+ рази на тиждень, коли на кухні вже є перше. Нова страва щотижня, мовлення і чекап Насті — з лютого й березня.", [
      dated(START, "jan-cv", "Старт пошуку: хвилі A і B, 20 людей для рефералів", "Див. Career → Weekly plan, тижні 1–4", 1, "nl"),
      dated(START, "jan-apply", "8–10 цільових подач на тиждень", "Лише компанії з реєстру IND; 5–7 ключових слів вакансії в CV; лист до 150 слів", 1, "nl"),
      dated("2027-01-05", "jan-messages", "5 повідомлень людям на тиждень", "Реферали від знайомих, 15-хвилинні розмови, follow-up після подачі", 1, "nl"),
      dated("2027-01-13", "jan-mock", "Mock-інтервʼю англійською щотижня", "По черзі: behavioral, live coding, system design. Записуй відповіді: переслухати і сказати коротше — так тренуєш і англійську, і чітку мову", 1, "nl"),
      follow(item("jan-node", "AI: основи LLM і старт курсів Claude Academy", "Див. роудмап «AI-навчання»: по 2–3 пункти на тиждень, без поспіху", 1, "learn"), LEARNING, "llm"),
      dated(CP1.date, "jan-checkpoint", `Контрольна точка 1: ${range(CP1.applications)} подач${CP1.calls ? `, ${range(CP1.calls)} дзвінків` : ""}`, CP1.text, 1, "nl"),
      dated("2027-01-22", "jan-finals", "STAR-історії 1–5 і pitch на 60 секунд", "Див. Career → Cheat sheets", 1, "nl"),
      dated("2027-01-04", "jan-dentist", "Стоматолог: консультація і коронка", "", 1, "health"),
      follow(item("jan-train", "Почати програму «Спорт»", "3 тренування на тиждень; 2 — тиждень зараховано", 1, "sport"), SPORT, "start"),
      follow(dated("2027-01-01", "jan-weigh", "Зважування: старт до 80 кг", "", 1, "sport"), SPORT, "s-measure"),
      dated("2027-01-01", "jan-habit", "Звичка місяця: режим сну 23/24:00 – 08/09:00", "Лягати до опівночі, вставати до девʼятої. Сон тримає все інше: вагу, фокус, інтервʼю", 1, "life"),
      follow(item("jan-cook", "Кухня і база: ніж, варіння, омлет", "Див. роудмап «Готування»; страва на тиждень — з лютого", 1, "cook"), COOKING, "kitchen", "base"),
      dated("2027-01-11", "jan-cookhome", "Готувати вдома 3+ рази на тиждень", "З 11.01, з того, що вже вмієш: омлет, паста, гречка, запечені овочі. Складність росте разом з кухнею", 1, "cook"),
      dated("2027-01-04", "jan-fastfood", "Фастфуд ≤ 1 раз на тиждень, без солодкої води", "Замість — омлет, перекус удома, заготовка. Вага змінюється на кухні", 1, "life"),
      dated("2027-01-01", "jan-water", "Вода 2 л щодня", "Пляшка на столі, склянка до кожного прийому їжі", 1, "health"),
      follow(item("jan-romanian", "Румунська: старт, 20 хв щодня", "Див. роудмап «Румунська»", 1, "ro"), ROMANIAN, "start"),
      item("jan-drive", "Водіння 1/6: центр раз на тиждень", "", 1, "mind"),
      item("jan-nophone", "Вечір без телефонів щотижня", "", 1, "love"),
      item("jan-auto", "Автоперекази в день зарплати", "", 1, "money"),
      item("jan-cushion", "Подушка +420 €", "Разом 420 €", 1, "money"),
      item("jan-invest", "Інвестиції +500 $", "Разом 500 $", 1, "money"),
      item("jan-battery", "Заміна акумулятора", "", 1, "car"),
      review("jan-review"),
    ]),
    month(2, 1, "Інтервʼю і лікування", "Найважчі тижні пошуку (з 15.02 — основний бій), тому нового стартує мінімум: шкіра, екран, страва і румунська розмова. Мобільність — з березня, Олівер — з квітня.", [
      item("feb-interviews", "Друга хвиля подач і перші технічні етапи", "Хвиля C і нові вакансії; mock на найслабший тип співбесіди", 1, "nl"),
      follow(item("feb-nooffer", "AI у продукті: SDK, стрімінг, tool calling, агенти", "Див. роудмап «AI-навчання». Курси Claude Academy — до кінця лютого", 1, "learn"), LEARNING, "ai-product", "academy"),
      item("feb-notes", "Нотатка після кожного інтервʼю", "", 1, "nl"),
      item("feb-derm", "Дерматолог: план лікування шкіри", "", 1, "health"),
      item("feb-skin", "Шкіра: щоденна рутина + SPF", "", 1, "health"),
      item("feb-train", "3 тренування на тиждень", "Мінімум 2 — тиждень зараховано", 1, "sport"),
      item("feb-habit", "Звичка місяця: ліміт екранного часу в телефоні", "", 1, "life"),
      item("feb-skin-habit", "Шкіра: рутина і SPF щоранку — у тижневому огляді", "Звичка, яку видно лише за кілька місяців: щонеділі відмічаєш, чи трималась", 1, "health"),
      follow(item("feb-dish", "1 нова страва на тиждень", "Кухню зібрано в січні. Див. роудмап «Готування»", 1, "cook"), COOKING, "d-chicken", "d-pasta", "d-grain", "d-salad"),
      item("feb-speak", "Чітка комунікація: відповіді mock-інтервʼю на запис", "Окремої звички немає: це частина щотижневого mock. Суть → 2–3 пункти → висновок, переслухати і сказати коротше", 1, "mind"),
      follow(item("feb-romanian", "Румунська: перша розмова, далі щотижня", "Одна тема на тиждень: родина, робота", 1, "ro"), ROMANIAN, "ro-t-first"),
      item("feb-drive", "Водіння 2/6: години пік", "", 1, "mind"),
      item("feb-cushion", "Подушка +420 €", "Разом 840 €", 1, "money"),
      item("feb-invest", "Інвестиції +500 $", "Разом 1,000 $", 1, "money"),
      item("feb-coffee", "Кавомашина", "", 0, "buy"),
      item("feb-ssd", "SSD", "", 0, "buy"),
      item("feb-carcheck", "Чекап машини", "", 1, "car"),
      review("feb-review"),
    ]),
    month(3, 1, "Фінальні етапи", "", [
      dated(CP2.date, "mar-checkpoint", `Контрольна точка 2: ${range(CP2.applications)} подач`, CP2.text, 1, "nl"),
      follow(item("mar-learn", "AI: RAG, якість і AI-кейс для співбесід", "Див. роудмап «AI-навчання». AI-фіча з цифрами — у CV", 1, "learn"), LEARNING, "rag", "quality", "prep"),
      item("mar-final", "2–3 процеси у фіналі одночасно", "Одна компанія швидша — попросити інших прискоритись", 1, "nl"),
      dated(OFFER.expected, "mar-offer", "Офер і переговори", `Медіанна дата оферу ~${ddmm(OFFER.expected)}. Не приймати одразу, згадати інші процеси, пройти чекліст оферу (Career → Cheat sheets)`, 1, "nl"),
      item("mar-blood", "Аналізи крові і мій чекап", "", 1, "health"),
      item("mar-nastya", "Настя: чекап", "Разом з моїм: один похід, одні аналізи", 1, "health"),
      item("mar-oliver", "Олівер: чекап ЖКТ і зубів", "Той самий місяць лікарів, що й наш; лікування — у квітні або в серпні", 1, "dog"),
      follow(item("mar-base5", "База з 5 страв без рецепта", "", 1, "cook"), COOKING, "d-norecipe"),
      follow(item("mar-prep", "Заготовки на 2–3 дні", "Економлять вечори в місяці фінальних етапів", 1, "cook"), COOKING, "s-prep"),
      item("mar-train", "3 тренування на тиждень", "Мінімум 2 — тиждень зараховано", 1, "sport"),
      follow(item("mar-mobility", "Мобільність 10 хв щодня", "Старт після двох місяців тренувань. Див. роудмап «Спорт»", 1, "sport"), SPORT, "h-neck", "h-thoracic", "h-hips", "h-hams"),
      item("mar-habit", "Звичка місяця: правило 48 год для покупок", "", 1, "life"),
      item("mar-drive", "Водіння 3/6: траса і вечірні поїздки", "", 1, "mind"),
      item("mar-trip", "Подорож №1: стенд-ап або місто", "", 0, "travel"),
      item("mar-cushion", "Подушка +420 €", "Разом 1,260 €", 1, "money"),
      item("mar-invest", "Інвестиції +500 $", "Разом 1,500 $", 1, "money"),
      item("mar-rar", "Пройти RAR", "", 1, "car"),
      item("mar-insurance", "Страхування", "", 1, "car"),
      dated(OFFER.expected, "mar-switch", "Є офер: що перемикається", "Подачі й повідомлення — стоп; румунська — пауза після A1, старт нідерландської; Fullstack — скорочений (квітень); подушка — на переїзд; план переїзду — окремо. Немає оферу — пункт пропускаєш", 0, "nl"),
      dated(OFFER.widenBy, "mar-planb", `Немає оферу до ${ddmm(OFFER.widenBy)}: розширити коло`, `${NO_OFFER.join(" ")} Решта плану не змінюється.`, 1, "nl"),
      follow(item("mar-romanian", "Румунська: теперішній час і щоденні теми", "", 1, "ro"), ROMANIAN, "m3"),
      item("mar-books", "Книги: 3 з 10", "Скільки встиг — не догоняти поспіхом", 1, "dev"),
      item("mar-think", "Критичне мислення: книга «Мислення швидке й повільне»", "Одна з 10 книг. Нотатка: 5 упереджень, які помічаєш у себе", 0, "mind"),
      item("mar-how", "Як працюють речі: 3 теми за квартал", "", 0, "dev"),
      item("mar-review", "Ревізія Q1", "Що вийшло за квартал, що змінити", 1, "review"),
      dated("2027-03-29", "mar-rest", "Легкий тиждень 29.03–04.04", "Після першої хвилі пошуку й AI-навчання: подачі за інерцією, нового не вчиш, тренування легкі. Звички — так, нові задачі — ні", 1, "mind"),
    ]),
    month(4, 2, "Фінальні етапи", "Другий етап: пошук до оферу. Відгуки не зупиняються, поки оферу немає; кожна відмова — нотатка, що покращити.", [
      item("apr-offer", `Ціль: оффер від ${euros(OFFER.base)} € gross`, "Немає до кінця квітня — пошук іде далі, решта плану не змінюється", 1, "nl"),
      item("apr-pipeline", "2+ процеси одночасно", "Не чекати відповіді від однієї компанії: нові відгуки йдуть паралельно", 1, "nl"),
      item("apr-feedback", "Розбір відмов: що змінити в CV та інтервʼю", "", 1, "nl"),
      follow(item("apr-learn", "Fullstack: Node.js рантайм і HTTP", "Див. роудмап «Fullstack»: з 05.04, після легкого тижня", 1, "learn"), FULLSTACK, "node-runtime", "http"),
      item("apr-fullstack", "Fullstack: повний чи скорочений", "Є офер — лишаються Node.js, основи NestJS і проєкт з AI-фічею; решту позначаєш бонусом. Немає — повний обсяг під розширений пошук", 1, "learn"),
      item("apr-declutter", "Розхаращення: продати або віддати непотрібне", "", 1, "life"),
      item("apr-train", "Сила 2 + біг 2 на тиждень", "Пробіжка — теж тренування: 4 заняття замість 3 силових. Мінімум 3 — тиждень зараховано", 1, "sport"),
      item("apr-dogwork", "Олівер: 3 заняття з навантаженням на тиждень", "10–15 хв: нюхова робота, пошук, команди — замість ще однієї прогулянки без завдання. З квітня, коли лютий і березень пошуку позаду", 1, "dog"),
      item("apr-drive", "Водіння 4/6: паркування в місті", "", 1, "mind"),
      follow(item("apr-romanian", "Румунська: перевірка A1", "Тест і 10 хвилин про себе без підготовки", 1, "ro"), ROMANIAN, "a1"),
      item("apr-cushion", "Подушка +420 €", "Разом 1,680 €", 1, "money"),
      item("apr-invest", "Інвестиції +500 $", "Разом 2,000 $", 1, "money"),
      item("apr-seiko", "Seiko: нагорода за оффер", "Коли буде оффер, не раніше", 0, "buy"),
      review("apr-review"),
    ]),
    month(5, 2, "Пошук без пауз", "", [
      item("may-apply", "Пошук роботи: 8–10 цільових подач на тиждень", `Доки немає оферу. ${NO_OFFER[NO_OFFER.length - 1]}`, 1, "nl"),
      item("may-network", "Нетворкінг: 5 розмов з людьми з компаній у Нідерландах", "Знайомі, колишні колеги, рекрутери: рекомендація сильніша за відгук", 1, "nl"),
      item("may-skill", "Підтягнути слабку тему з інтервʼю", "Те, на чому найчастіше сипався: одна тема на місяць", 1, "nl"),
      follow(item("may-learn", "Fullstack: основи NestJS і старт проєкту", "Див. роудмап «Fullstack». NestJS API поруч із Next.js", 1, "learn"), FULLSTACK, "nest-core"),
      item("may-train", "Сила 2 + біг 2 на тиждень", "Сила — з турніком; мінімум 3 — тиждень зараховано", 1, "sport"),
      item("may-drive", "Водіння 5/6: довга поїздка", "", 1, "mind"),
      follow(item("may-romanian", "Румунська: 10 хв щодня, не обірвати", "", 1, "ro"), ROMANIAN, "keep"),
      item("may-cushion", "Подушка +420 €", "Разом 2,100 €", 1, "money"),
      item("may-invest", "Інвестиції +500 $", "Разом 2,500 $", 1, "money"),
      review("may-review"),
    ]),
    month(6, 2, "Півроку", "", [
      item("jun-search", "Ревізія пошуку за пів року", "Скільки відгуків, інтервʼю, фінальних етапів; що працює — більше, що ні — прибрати", 1, "nl"),
      item("jun-mock", "2 mock-інтервʼю перед новою хвилею відгуків", "", 1, "nl"),
      follow(item("jun-learn", "Fullstack: NestJS глибше — guards, interceptors, Swagger", "Див. роудмап «Fullstack»", 1, "learn"), FULLSTACK, "nest-deep"),
      item("jun-skin", "Шкіра: контроль", "", 1, "health"),
      item("jun-drive", "Водіння 6/6: впевнено у великому місті", "", 1, "mind"),
      item("jun-vacuum", "Пилосос", "", 0, "buy"),
      item("jun-soda", "Газованка замість покупної води", "", 0, "buy"),
      follow(item("jun-cook", "Готувати вдома 4–5 разів на тиждень", "", 1, "cook"), COOKING, "n-home45"),
      follow(item("jun-romanian", "Румунська: підсумок півроку, A2", "Розмова 15 хв без переходу на іншу мову", 1, "ro"), ROMANIAN, "a2"),
      item("jun-train", "Сила 2 + біг 2 на тиждень", "", 1, "sport"),
      item("jun-gym", "Зал або вуличний майданчик з турніком", "Див. роудмап «Спорт»", 1, "sport"),
      item("jun-halfreg", "Обрати забіг на 10 км", "Вересень; напівмарафон у жовтні — бонус", 1, "sport"),
      item("jun-dog", "Олівер: нові місця для занять", "Парк для пошуку, маршрути, де можна без повідця", 1, "dog"),
      item("jun-budget", "Перевірка бюджету: 11% на інвестиції", "", 1, "money"),
      item("jun-cushion", "Подушка +420 €", "Разом 2,520 €", 1, "money"),
      item("jun-invest", "Інвестиції +500 $", "Разом 3,000 $", 1, "money"),
      item("jun-date", "Побачення місяця", "", 1, "love"),
      item("jun-books", "Книги: 5 з 10", "", 1, "dev"),
      item("jun-how", "Як працюють речі: 3 теми за квартал", "", 0, "dev"),
      item("jun-review", "Ревізія Q2", "Що вийшло за квартал, що змінити", 1, "review"),
    ]),
    month(7, 3, "Ритм", "Третій етап: ритм. Нових звичок до жовтня не додаємо: ті, що є, мають триматися без зусиль.", [
      item("jul-search", "Пошук роботи: 8–10 цільових подач на тиждень", "Доки немає оферу. Є оффер — план переїзду додається окремо", 1, "nl"),
      item("jul-mock", "2 mock-інтервʼю за місяць", "Доки немає оферу: щотижневі mock закінчились у червні, а форму треба тримати", 1, "nl"),
      follow(item("jul-learn", "Fullstack: бази даних і auth у NestJS", "Див. роудмап «Fullstack»", 1, "learn"), FULLSTACK, "db", "auth"),
      item("jul-train", "Сила 2 + біг 2 на тиждень", "Мінімум 3 — тиждень зараховано", 1, "sport"),
      follow(item("jul-halfprep", "Підготовка до 10 км", "Див. роудмап «Спорт»", 1, "sport"), SPORT, "t-route", "t-long"),
      item("jul-dentist", "Стоматолог: чистка (через 6 міс)", "", 1, "health"),
      item("jul-trip", "Подорож №2: з палатками", "", 0, "travel"),
      item("jul-cushion", "Подушка +620 €", "Разом 3,140 €. Не виходить і це, і інвестиції — спершу подушка", 1, "money"),
      item("jul-invest", "Інвестиції +500 $", "Разом 3,500 $", 1, "money"),
      item("jul-date", "Побачення місяця", "", 1, "love"),
      review("jul-review"),
    ]),
    month(8, 3, "Дім", "", [
      item("aug-search", "Пошук роботи: 8–10 цільових подач на тиждень", "Доки немає оферу. Є оффер — план переїзду додається окремо", 1, "nl"),
      item("aug-mock", "2 mock-інтервʼю за місяць", "Доки немає оферу: щотижневі mock закінчились у червні, а форму треба тримати", 1, "nl"),
      item("aug-vinyl", "Вініловий програвач для Насті", "", 1, "love"),
      item("aug-treat", "Лікування за чекапами: я, Настя, Олівер", "", 1, "health"),
      follow(item("aug-learn", "Fullstack: тести, real-time і черги", "Див. роудмап «Fullstack»", 1, "learn"), FULLSTACK, "testing", "realtime"),
      item("aug-train", "Сила 2 + біг 2 на тиждень", "Кожен четвертий тиждень легкий", 1, "sport"),
      follow(item("aug-gymcheck", "Перше підтягування", "Турнік з травня — серпень його фініш", 1, "sport"), SPORT, "b-first"),
      follow(item("aug-halfplan", "Напівмарафон: так чи ні", "Так — якщо 10 км даються легко і без болю", 0, "sport"), SPORT, "hm-register"),
      item("aug-trip", "Подорож №3: F1 або стенд-ап", "", 0, "travel"),
      item("aug-waffle", "Вафельниця", "", 0, "buy"),
      item("aug-cushion", "Подушка +620 €", "Разом 3,760 €. Не виходить і це, і інвестиції — спершу подушка", 1, "money"),
      item("aug-invest", "Інвестиції +500 $", "Разом 4,000 $", 1, "money"),
      item("aug-date", "Побачення місяця", "", 1, "love"),
      review("aug-review"),
    ]),
    month(9, 3, "Впевненість", "", [
      item("sep-search", "Пошук роботи: 8–10 цільових подач на тиждень", "Доки немає оферу. Є оффер — план переїзду додається окремо", 1, "nl"),
      item("sep-mock", "2 mock-інтервʼю за місяць", "Доки немає оферу: щотижневі mock закінчились у червні, а форму треба тримати", 1, "nl"),
      item("sep-skin", "Шкіра: результат", "", 1, "health"),
      item("sep-talk", "Чітка комунікація: виступ на зустрічі команди", "Підготувати 3 пункти, сказати за 2 хвилини, попросити фідбек", 1, "mind"),
      follow(item("sep-learn", "Fullstack: Docker, CI і деплой", "Див. роудмап «Fullstack»", 1, "learn"), FULLSTACK, "ops"),
      item("sep-train", "Сила 2 + біг 2 на тиждень", "Тиждень перед забігом — легкий", 1, "sport"),
      follow(item("sep-10k", "Забіг 10 км", "", 1, "sport"), SPORT, "t-race"),
      item("sep-cushion", "Подушка +620 €", "Разом 4,380 €. Не виходить і це, і інвестиції — спершу подушка", 1, "money"),
      item("sep-invest", "Інвестиції +500 $", "Разом 4,500 $", 1, "money"),
      item("sep-date", "Побачення місяця", "", 1, "love"),
      item("sep-books", "Книги: 8 з 10", "", 1, "dev"),
      item("sep-how", "Як працюють речі: 3 теми за квартал", "", 0, "dev"),
      item("sep-review", "Ревізія Q3", "Що вийшло за квартал, що змінити", 1, "review"),
    ]),
    month(10, 4, "Вау-місяць", "Четвертий етап: вау і закриття року.", [
      item("oct-search", "Пошук роботи: 8–10 цільових подач на тиждень", "Доки немає оферу. Є оффер — план переїзду додається окремо", 1, "nl"),
      item("oct-mock", "2 mock-інтервʼю за місяць", "Доки немає оферу: щотижневі mock закінчились у червні, а форму треба тримати", 1, "nl"),
      follow(item("oct-learn", "Fullstack: проєкт у проді, Node.js і NestJS у CV", "Див. роудмап «Fullstack». Коли 15 хвилин без пауз про свій API", 1, "learn"), FULLSTACK, "project", "interview"),
      item("oct-train", "Сила 2 + біг 2 на тиждень", "Після забігів — не зупинятись", 1, "sport"),
      item("oct-winter", "План на зиму: зал або доріжка", "Щоб з листопада кардіо не залежало від погоди", 1, "sport"),
      follow(item("oct-half", "Напівмарафон", "Якщо в серпні вирішив «так»", 0, "sport"), SPORT, "hm-race"),
      item("oct-trip", "Подорож №4: за межі Європи", "", 0, "travel"),
      item("oct-matar", "Парфум Matar, Spirit of the Kings", "", 0, "buy"),
      item("oct-think", "Звичка: рішення тижня письмово", "Одне рішення чи новина: факти, аргументи проти, що змінило б думку", 1, "mind"),
      item("oct-cushion", "Подушка +620 €", "Разом 5,000 €", 1, "money"),
      item("oct-invest", "Інвестиції +500 $", "Разом 5,000 $ — ціль року", 1, "money"),
      item("oct-date", "Побачення місяця", "", 1, "love"),
      review("oct-review"),
    ]),
    month(11, 4, "Закриття справ", "", [
      item("nov-search", "Пошук роботи: 8–10 цільових подач на тиждень", "Доки немає оферу. Є оффер — план переїзду додається окремо", 1, "nl"),
      item("nov-mock", "2 mock-інтервʼю за місяць", "Доки немає оферу: щотижневі mock закінчились у червні, а форму треба тримати", 1, "nl"),
      item("nov-train", "Сила 2 + кардіо 2 на тиждень", "Сила новим блоком, кардіо під дахом", 1, "sport"),
      follow(item("nov-winter", "Зимовий режим: кардіо в залі, новий силовий блок", "Див. роудмап «Спорт»", 1, "sport"), SPORT, "wi-cardio", "wi-block"),
      follow(item("nov-habit", "Звичка місяця: 8 000 кроків щодня", "У темні місяці рух сам не трапляється", 1, "sport"), SPORT, "wi-steps"),
      item("nov-bitty", "Bitty pop!: фінал колекції", "", 1, "life"),
      item("nov-razor", "Бритва", "", 0, "buy"),
      item("nov-cushion", "Перевірка: подушка 5,000 €", "", 1, "money"),
      item("nov-invest", "Інвестиції: 11% бюджету", "Ціль 5,000 $ уже є; далі — за звичкою", 1, "money"),
      item("nov-nosell", "Портфель без жодної продажі", "", 1, "money"),
      item("nov-date", "Побачення місяця", "", 1, "love"),
      review("nov-review"),
    ]),
    month(12, 4, "Завершення", "", [
      item("dec-search", "Пошук роботи: 8–10 цільових подач на тиждень", "Доки немає оферу. Є оффер — план переїзду додається окремо", 1, "nl"),
      item("dec-mock", "2 mock-інтервʼю за місяць", "Доки немає оферу: щотижневі mock закінчились у червні, а форму треба тримати", 1, "nl"),
      item("dec-trip", "Подорож №5: різдвяна, разом", "", 0, "travel"),
      item("dec-train", "Сила 2 + кардіо 2 на тиждень", "Легкий тиждень перед святами, але не пропуск", 1, "sport"),
      follow(dated("2027-12-13", "dec-test", "Тест рівня: порівняти з січнем", "Віджимання, присідання, планка — рік у цифрах", 1, "sport"), SPORT, "wi-test"),
      item("dec-habits", "Звички року: що лишається у 2028", "Пройти тижневі огляди: які звички трималися без зусиль, які — ні і чому", 1, "life"),
      follow(dated("2027-12-20", "dec-weigh", "Фінальне зважування: 80 кг", "", 1, "sport"), SPORT, "w-80"),
      item("dec-dog", "Олівер: рік з навантаженням, ЖКТ і зуби в порядку", "", 1, "dog"),
      follow(item("dec-dishes", "15+ страв у репертуарі", "", 1, "cook"), COOKING, "m-15"),
      item("dec-invest", "Інвестиції: 11% бюджету", "", 1, "money"),
      item("dec-invested", "Перевірка: 5,000 $ інвестовано", "", 1, "money"),
      item("dec-date", "Побачення місяця", "", 1, "love"),
      item("dec-books", "Книги: 10 з 10", "", 1, "dev"),
      item("dec-how", "Як працюють речі: 3 теми за квартал", "", 0, "dev"),
      item("dec-review", "Підсумки року, ревізія Q4", "", 1, "review"),
      item("dec-plan", "План 2028", "", 1, "review"),
    ]),
  ],
};
