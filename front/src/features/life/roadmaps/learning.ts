/**
 * AI learning: what to learn about AI for the job search in the Netherlands, by topic, in the order of Career → Weekly
 * plan from 04.01 (its first Monday, with the job search) to 28.03.2027, about three items a week rather than a crammed January; Node.js and NestJS follow it
 * in fullstack.ts after a light week. Python waits for the offer: the target is a frontend role and Node.js comes next. It lived in Career as its Learning tab
 * (then with Node.js in it) until it moved here, so its weeks show in the calendar with everything else; the progress
 * came along under the same slug and item ids (back/app/roadmaps/router.py). Ids are kept forever (see types.ts).
 */

import { dated, look, item, type RoadmapDef } from "@/features/life/roadmaps/types";

const TRACK = {
  py: look("amber", "Python"),
  ai: look("blue", "AI"),
  node: look("emerald", "Node.js"),
  prep: look("stone", "Співбесіди"),
};

export const LEARNING: RoadmapDef = {
  slug: "learning",
  label: "AI learning",
  lead: "AI для пошуку роботи в Нідерландах, по темах і в порядку тижневого плану Career: основи LLM, курси Claude Academy у своєму темпі, AI у продукті, RAG і якість — з понеділка 04.01 до 28.03, приблизно 3 пункти на тиждень. Frontend system design — у січні, до перших технічних етапів. Потім легкий тиждень і з 05.04 роудмап «Fullstack» (Node.js і NestJS). Кольорова рамка позначає must-have для співбесід. Python — бонус, після оферу.",
  finish: "Senior React, який вміє вбудувати LLM у продукт і розповісти про свою AI-фічу з цифрами.",
  area: "learn",
  topics: [
    {
      key: "python",
      look: TRACK.py,
      title: "Python",
      when: "бонус, після оферу",
      why: "Ціль — Senior Frontend / Product, а з квітня йде Node.js: Python лише забирав би ті самі 5–7 годин на тиждень. Пауза до оферу; далі — для AI-експериментів, не як бекенд для резюме.",
      items: [item("py", "Python", "Те, що вже вчите — один пункт, без деталізації", 0)],
    },
    {
      key: "llm",
      look: TRACK.ai,
      title: "Основи LLM",
      when: "тижні 1–3 · 04–24.01",
      from: "2027-01-04",
      to: "2027-01-24",
      why: "Фундамент: без цього AI-фічі виглядають як магія, а на співбесіді питають саме це.",
      items: [
        item("l-tok", "Токени і контекст", "Context window, ліміти, вартість", 1),
        item("l-param", "Параметри генерації", "Temperature, max tokens, stop sequences", 1),
        item("l-prompt", "Prompt engineering", "System prompt, приклади, XML-теги, ролі", 1),
        item("l-model", "Вибір моделі", "Якість vs ціна vs затримка", 1),
        item("l-struct", "Structured output", "JSON Schema, валідація відповіді", 1),
        item("l-limit", "Обмеження LLM", "Галюцинації, застарілі знання, недетермінованість", 1),
      ],
    },
    {
      key: "academy",
      look: TRACK.ai,
      title: "Курси Claude Academy",
      when: "у своєму темпі · 04.01–28.02",
      from: "2027-01-04",
      to: "2027-02-28",
      why: "Безкоштовні, з бейджем для LinkedIn, разом ~8,5 год. Пʼятий, Introduction to evals, — у березні, в темі про якість. Кожен курс одразу застосовуйте у проєкті.",
      items: [
        // The Academy is retiring "Building with the Claude API" and both older MCP courses (c-api, c-mcp1, c-mcp2), so
        // these are the ones it names instead. Introduction to evals is in "quality", next to the evals themselves. Their days are fixed, so each is in the week Career gives it.
        dated("2027-01-08", "c-plat", "Claude Platform 101", "1,5 год: перший запит, вибір моделі, агентний цикл, tools, MCP. Є приклади на TypeScript", 1),
        dated("2027-01-20", "c-tool", "Tool use with the Messages API", "1,5 год: надійні, паралельні й потокові виклики. Приклади на Python — досить читати", 1),
        dated("2027-02-04", "c-mcp", "Build an MCP server", "2,5 год: інструменти, ресурси, авторизація, підключення до Claude Code. Приклади на Python — досить читати", 1),
        dated("2027-02-18", "c-ctx", "Give Claude the right context", "2 год: файли, цитування джерел, prompt caching, памʼять агента — вступ до RAG", 1),
        dated("2027-02-22", "c-code", "Claude Code in action", "1 год: CLAUDE.md, hooks, GitHub Actions, перевірка результату", 0),
        dated("2027-02-25", "c-li", "Бейджі в LinkedIn", "Licenses & Certifications", 1),
      ],
    },
    {
      key: "ai-product",
      look: TRACK.ai,
      title: "AI у продукті (TypeScript)",
      when: "тижні 4–7 · 25.01–21.02",
      from: "2027-01-25",
      to: "2027-02-21",
      why: "Ваша головна відмінність: senior React, який вміє вбудувати LLM у продукт. На старті вистачить Next.js route handlers — окремий Node-бекенд не потрібен.",
      items: [
        item("p-sdk", "Claude API / Anthropic SDK", "Messages API, системні промпти, обробка помилок", 1),
        item("p-stream", "Streaming", "Стрімінг відповіді з сервера в UI", 1),
        item("p-vercel", "Vercel AI SDK", "streamText, useChat, generateObject", 1),
        item("p-tool", "Tool calling", "Модель викликає ваші функції", 1),
        item("p-agent", "Агентний цикл", "Loop: модель → інструмент → результат → модель", 1),
        item("p-mcp", "MCP", "Свій MCP-сервер, підключення до клієнта", 1),
        item("p-cache", "Prompt caching", "Як знизити вартість і затримку", 0),
        item("p-ux", "UX для AI", "Стани завантаження, переривання, повтор, фідбек", 1),
      ],
    },
    {
      key: "fsd",
      look: TRACK.prep,
      title: "Frontend system design",
      when: "тиждень 4 · 25–31.01",
      from: "2027-01-25",
      to: "2027-01-31",
      why: "Mock #3 у Career — саме frontend system design, і перші технічні етапи йдуть у лютому: до них, а не в березні.",
      items: [item("i-fsd", "Frontend system design", "News feed, autocomplete, design system для багатьох команд", 1)],
    },
    {
      key: "rag",
      look: TRACK.ai,
      title: "RAG: пошук по своїх даних",
      when: "тижні 8–9 · 22.02–07.03",
      from: "2027-02-22",
      to: "2027-03-07",
      why: "Найпоширеніший сценарій AI у компаніях: відповіді по документах.",
      items: [
        item("r-emb", "Embeddings", "Що це і як рахувати схожість", 1),
        item("r-chunk", "Chunking", "Як різати документи на шматки", 1),
        item("r-pgv", "pgvector", "Векторний пошук у PostgreSQL", 1),
        item("r-ret", "Retrieval і reranking", "Top-k, гібридний пошук, переранжування", 0),
        item("r-cite", "Цитування джерел", "Відповідь із посиланнями на документи", 0),
      ],
    },
    {
      key: "quality",
      look: TRACK.ai,
      title: "Якість, вартість і безпека AI",
      when: "тижні 10–11 · 08–21.03",
      from: "2027-03-08",
      to: "2027-03-21",
      why: "Те, що відрізняє демо від продакшн-фічі. Сильні аргументи на співбесіді.",
      items: [
        item("c-eval", "Курс Claude Academy: Introduction to evals", "1 год: вибір моделі, перший набір тестів, evals у CI. Бейдж — у LinkedIn", 1),
        item("q-eval", "Evals", "Набір тестових запитів, оцінка відповідей", 1),
        item("q-cost", "Вартість і затримка", "Лог токенів, бюджет на запит", 1),
        item("q-fall", "Fallback і ретраї", "Таймаути, rate limits, запасна модель", 0),
        item("q-trace", "Трейсинг", "Langfuse або аналог: що модель бачила і відповіла", 0),
        item("q-inj", "Prompt injection", "Що це і як зменшити ризик", 1),
        item("q-num", "Цифри для CV", "Виміряти свою AI-фічу: час, вартість, точність", 1),
      ],
    },
    {
      key: "prep",
      look: TRACK.prep,
      title: "Готовність до співбесід",
      when: "тижні 11–12 · 15–28.03",
      from: "2027-03-15",
      to: "2027-03-28",
      why: "Пункти-фінішні: коли вони готові, AI можна чесно додати в CV. Співбесіди почнуться раніше — AI-кейс розповідай таким, який він є на той момент. Node.js і NestJS — у роудмапі «Fullstack».",
      items: [
        item("i-ai3", "AI-кейс на 2–3 хвилини", "Що зробив, яка модель, проблеми, цифри", 1),
        item("i-repo", "Проєкт на GitHub", "Чистий README, закріплений у профілі", 0),
      ],
    },
  ],
};
