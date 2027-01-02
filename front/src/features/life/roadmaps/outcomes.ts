/**
 * What each month of the 2027 roadmaps gives if its plan is done: the results in a few lines, and the habits and
 * goals of Life → Improvements it completes ("done") or moves along ("step"). Improvements are the owner's own list,
 * so they are named here by their ids there; one deleted from the list is simply left out of the overview.
 *
 * A habit is done in its third month, not its first: one month only starts it, three months of week reviews show
 * it holds. One-off things (a check-up, a declutter) are done in the month they happen.
 */

import { checkpoint, ddmm, euros, OFFER, PLAN, range } from "@/features/life/career/plan";

export type Will = "done" | "step";
export type OutcomeLink = { id: string; will: Will; /** Which part of the month does it. */ via: string };
export type MonthOutcome = { result: string[]; improvements: OutcomeLink[] };

const CP1 = checkpoint(1);
const CP2 = checkpoint(2);

// The Improvements items, by what they are, so the months below read as plain words.
const I = {
  sleep: "48d0871c4fa94e0d91a9d719a1a40dc4",
  autosave: "8de2cb01521449e6a47f6ea8727a79b4",
  strength: "6ecc98fa850143dcac97e89e4411a206",
  cardio: "7e9ad1d0155a4978b917bea2bc88bbd8",
  posture: "ec735e920b924747af3ab66920f4fd52",
  dentist: "30ba64be0a0d4739ab26797bb0e83680",
  checkup: "ba59ccba5a4646dd8a94e7a538aa235c",
  cooking: "13fcd7db1c1c4563bfb7b152d6bc41eb",
  diet: "65a01fa54324413590b925a818b936ba",
  water: "62df1d9a8be64e31a1fc8dc23b6cc1da",
  fastfood: "a25325c80779403d9582d2635d1a9fa6",
  skinRoutine: "7c2ea0795fbe40de90a71147be70cecd",
  spf: "1eda92538a994c5eba4a35b42c932f18",
  screen: "8f1ecf3c8a444651b9cf4bb8bfc2a05c",
  english: "8c07ee7b89614d3f8a9f05c6c30bd11e",
  books: "900f5cf6ecd749e28f6558f831af425b",
  howThings: "add5e78f1187452fb96ca71fd0f6434e",
  review: "7983d82d2fb14e91bd4e867a718ff395",
  cushion: "c8987f5e1228429caac64987e0308483",
  carService: "ebaa179d8ccc48e5b14b50d5d2668125",
  declutter: "a16f8b87bc3f499fad7dcd16f9404903",
  dates: "d2898353a92842d0afe375e06d2c987d",
  gifts: "ef0d980ab1b748d3a08f3815f2856e55",
  memories: "7d9f4e9a22584b32b3846e039e5af793",
  newEachSeason: "60dae55afb284acc9c06146464d43a15",
};

const done = (id: string, via: string): OutcomeLink => ({ id, will: "done", via });
const step = (id: string, via: string): OutcomeLink => ({ id, will: "step", via });

/** By month, "2027-01". */
export const OUTCOMES: Record<string, MonthOutcome> = {
  "2027-01": {
    result: [
      `Пошук стартував ${ddmm(PLAN[0].from)}: ${range(CP1.applications)} цільових подач${CP1.calls ? ` і ${range(CP1.calls)} дзвінків` : ""} до ${ddmm(CP1.date)}, STAR-історії і pitch готові, mock щотижня`,
      "12 силових: тіло звикло до трьох на тиждень, є точка відліку — заміри, тест, вага",
      "Режим сну 23/24:00 – 08/09:00 тримається цілий місяць — перший з трьох, після яких він звичка",
      "Кухня зібрана; ніж, варіння і омлет — напамʼять; вдома готуєш 3+ рази на тиждень",
      "Фастфуд ≤ 1 раз на тиждень і 2 л води щодня — перший місяць з трьох",
      "Румунська: вимова, 150 слів, можеш представитися",
      "Подушка 420 €, інвестиції 500 $, автоперекази в день зарплати; новий акумулятор",
    ],
    improvements: [
      step(I.sleep, "Звичка місяця: режим сну, місяць 1 з 3"),
      done(I.autosave, "Автоперекази в день зарплати"),
      step(I.strength, "Перший місяць по 3 тренування"),
      step(I.dentist, "Консультація і коронка"),
      step(I.cooking, "Кухня, база і 3+ вечері вдома щотижня"),
      step(I.fastfood, "Фастфуд ≤ 1 раз на тиждень, місяць 1 з 3"),
      step(I.diet, "Правило тарілки, білок у кожному прийомі їжі"),
      step(I.water, "Вода 2 л щодня, місяць 1 з 3"),
      step(I.cushion, "+420 €"),
      step(I.dates, "Вечір без телефонів щотижня"),
      step(I.review, "Перший огляд місяця"),
      step(I.carService, "Заміна акумулятора"),
    ],
  },
  "2027-02": {
    result: [
      "Друга хвиля подач і перші технічні етапи, до них — frontend system design; перша AI-фіча у своєму проєкті: SDK, стрімінг, tool calling",
      "План лікування шкіри від дерматолога, щоденна рутина і SPF",
      "Ліміт екранного часу в телефоні працює",
      "Нова страва щотижня; румунською — перша розмова з живою людиною",
      "Два місяці по 3 силові: робочі ваги знайдено, повтори ростуть щотижня",
      "Mock щотижня на запис: відповіді англійською коротші й чіткіші",
      "Подушка 840 €, інвестиції 1,000 $, машина пройшла чекап",
    ],
    improvements: [
      step(I.screen, "Звичка місяця: ліміт екранного часу, місяць 1 з 3"),
      step(I.skinRoutine, "Шкіра: щоденна рутина, місяць 1 з 3"),
      step(I.spf, "SPF щоранку, місяць 1 з 3"),
      done(I.carService, "Чекап машини"),
      step(I.english, "Mock-інтервʼю англійською щотижня, на запис"),
      step(I.sleep, "Режим сну, місяць 2 з 3"),
      step(I.fastfood, "Фастфуд ≤ 1 раз, місяць 2 з 3"),
      step(I.water, "Вода 2 л, місяць 2 з 3"),
      step(I.cooking, "Нова страва щотижня"),
      step(I.cushion, "+420 €, разом 840 €"),
    ],
  },
  "2027-03": {
    result: [
      `${range(CP2.applications)} подач до ${ddmm(CP2.date)}, 2–3 фінали, офер і переговори за чеклістом — або розширене коло пошуку після ${ddmm(OFFER.widenBy)}`,
      "RAG і якість AI: AI-фіча з цифрами — у CV",
      "Етап 1 «База» пройдено: близько 36 силових, вага 78–79 кг; режим сну, фастфуд ≤ 1 раз і вода 2 л — звички",
      "Мобільність 10 хвилин щодня стартувала",
      "Готовий план на випадок оферу: що зупиняється і що стартує; легкий тиждень 29.03–04.04 перед новим етапом",
      "5 страв без рецепта і заготовки на 2–3 дні",
      "Аналізи і чекап — твій, Насті й Олівера (ЖКТ, зуби)",
      "RAR і страхування машини; правило 48 годин для покупок",
      "Подушка 1,260 €, інвестиції 1,500 $, 3 книги з 10, ревізія першого кварталу",
    ],
    improvements: [
      done(I.strength, "Три місяці по 3 тренування"),
      done(I.sleep, "Режим сну третій місяць поспіль"),
      done(I.fastfood, "Фастфуд ≤ 1 раз третій місяць поспіль"),
      done(I.water, "Вода 2 л третій місяць поспіль"),
      step(I.posture, "Мобільність 10 хв щодня, місяць 1 з 3"),
      step(I.english, "Mock-інтервʼю англійською щотижня, на запис"),
      done(I.cooking, "5 страв без рецепта і заготовки"),
      done(I.checkup, "Аналізи крові і чекап"),
      done(I.review, "Три огляди місяця і ревізія Q1"),
      step(I.books, "3 книги з 10"),
      step(I.howThings, "Як працюють речі: 3 теми (бонус)"),
      step(I.cushion, "Разом 1,260 €"),
    ],
  },
  "2027-04": {
    result: [
      `Офер від ${euros(OFFER.base)} € gross — або 2+ процеси в роботі і розбір відмов, що змінити`,
      "Node.js: рантайм і HTTP без фреймворку — фундамент під NestJS; обсяг Fullstack вирішено",
      "Шкіра, SPF і ліміт екрана — третій місяць, тепер звички",
      "Перший тест 02.04: орієнтир 20 віджимань (у січні 15), планка 60 с; біг стартував — 2 пробіжки між силовими; Олівер отримує 3 заняття з навантаженням",
      "Румунська A1: тест і 10 хвилин про себе без підготовки",
      "Зайве продано або віддано; подушка 1,680 €, інвестиції 2,000 $",
    ],
    improvements: [
      done(I.screen, "Ліміт екрана третій місяць поспіль"),
      done(I.skinRoutine, "Рутина третій місяць поспіль"),
      done(I.spf, "SPF третій місяць поспіль"),
      step(I.posture, "Мобільність, місяць 2 з 3"),
      step(I.cardio, "Біг: з нуля до 5 км"),
      done(I.declutter, "Продати або віддати непотрібне"),
      step(I.cushion, "Разом 1,680 €"),
    ],
  },
  "2027-05": {
    result: [
      "Пошук без пауз: 8–10 цільових подач щотижня, 5 розмов з людьми з компаній у Нідерландах",
      "Слабку тему з інтервʼю підтягнуто",
      "Основи NestJS; проєкт — NestJS API поруч із Next.js — стартував",
      "3 тренування на тиждень і 10 хвилин румунської щодня не обірвались",
      "Подушка 2,100 €, інвестиції 2,500 $",
    ],
    improvements: [
      done(I.posture, "Третій місяць мобільності щодня"),
      step(I.english, "Mock-інтервʼю англійською щотижня"),
      step(I.cardio, "Дві пробіжки на тиждень"),
      step(I.cushion, "Разом 2,100 €"),
    ],
  },
  "2027-06": {
    result: [
      "Ревізія пошуку за пів року і 2 mock-інтервʼю перед новою хвилею",
      "Перші 5 км без зупинок; вуличний турнік у тижні; кінець етапу «Обʼєм», вага близько 79 кг",
      "Румунська: пів року, розмова 15 хвилин",
      "Бюджет з 11% на інвестиції; подушка 2,520 €, інвестиції 3,000 $",
      "Вдома готуєш 4–5 разів на тиждень, побачення раз на місяць, 5 книг з 10; в Олівера нові місця для занять",
    ],
    improvements: [
      done(I.cardio, "Перші 5 км"),
      done(I.english, "Пів року mock-інтервʼю англійською щотижня"),
      step(I.diet, "Білок щодня, вага близько 79 кг"),
      step(I.dates, "Побачення місяця"),
      step(I.books, "5 книг з 10"),
      step(I.cushion, "Разом 2,520 €"),
    ],
  },
  "2027-07": {
    result: [
      "Другий тест 02.07: орієнтир 25 віджимань; етап «Сила» і підготовка до 10 км",
      "NestJS-проєкт: Postgres з міграціями і вхід",
      "Стоматолог: чистка через пів року",
      "Пошук триває, доки немає оферу, з 2 mock на місяць; подушка 3,140 €, інвестиції 3,500 $",
      "Подорож з палатками (бонус)",
    ],
    improvements: [
      done(I.dentist, "Чистка через 6 місяців"),
      step(I.newEachSeason, "Подорож з палатками"),
      step(I.cushion, "Разом 3,140 €"),
    ],
  },
  "2027-08": {
    result: [
      "Лікування за чекапами: ти, Настя, Олівер",
      "Вініловий програвач для Насті",
      "Рішення про напівмарафон",
      "У проєкті тести, WebSockets і черги",
      "Подушка 3,760 €, інвестиції 4,000 $",
    ],
    improvements: [step(I.gifts, "Вініловий програвач для Насті"), step(I.memories, "Подорож №3 і побачення"), step(I.cushion, "Разом 3,760 €")],
  },
  "2027-09": {
    result: ["Забіг 10 км", "Етап «Сила» пройдено, вага 79–80 кг", "Проєкт у Docker, з CI і задеплоєний", "Шкіра: результат лікування", "Виступ на зустрічі команди: коротко і по суті", "8 книг з 10, подушка 4,380 €, інвестиції 4,500 $"],
    improvements: [step(I.newEachSeason, "Забіг 10 км"), step(I.books, "8 книг з 10")],
  },
  "2027-10": {
    result: ["Подушка 5,000 € і інвестиції 5,000 $ — обидві цілі року", "Node.js і NestJS — у CV і LinkedIn, з проєктом у проді", "Подорож за межі Європи", "Напівмарафон, якщо в серпні вирішив «так»", "Нова звичка: рішення тижня письмово, з аргументами проти"],
    improvements: [done(I.cushion, "5,000 € — ціль року"), step(I.memories, "Подорож за межі Європи"), step(I.newEachSeason, "Напівмарафон або подорож")],
  },
  "2027-11": {
    result: ["Зимовий режим: 3 силові, 2 кардіо під дахом і 8 000 кроків щодня", "Bitty pop!: колекцію завершено", "Портфель без жодної продажі за рік", "Інвестиції — 11% бюджету за звичкою"],
    improvements: [step(I.cardio, "2 кардіо під дахом щотижня"), step(I.strength, "Етап «Мʼязи»: 3 силові на тиждень")],
  },
  "2027-12": {
    result: ["80 кг", "Тест 31.12: рік у цифрах проти січня", "15+ страв у репертуарі", "Олівер: рік з навантаженням, ЖКТ і зуби в порядку", "10 книг з 10", "Підсумки року і план 2028"],
    improvements: [done(I.books, "10 книг з 10"), done(I.diet, "80 кг і 15+ страв"), done(I.dates, "Побачення щомісяця з червня і вечір без телефонів щотижня")],
  },
};
