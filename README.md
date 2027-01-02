# Olivia

A personal dashboard. Its most developed area is **Investing**: net worth across every account, a stock portfolio tracker (live quotes, rebalancing, funding, trades, performance vs the S&P 500), a crypto workspace, **Cinematography** (your ratings of films, series, cartoons, anime and TV shows, with TMDB details, IMDb ratings and tops) and **Library** (books, comics, manga and magazines).

- **Frontend:** Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS 4, TypeScript (`front/`)
- **Backend:** FastAPI, Pydantic, psycopg 3 with a Postgres connection pool (`back/`)
- **Database:** Postgres (Neon). Tables are created automatically on startup, once per schema change.
- **Market data:** Yahoo Finance (prices, S&P 500 benchmark), Stooq (price fallback), Finviz (names, sectors, P/E, EPS, beta, dividend yield), CoinGecko (crypto), National Bank of Ukraine (official exchange rates), Frankfurter (historical FX for trades)

## Quick start

You need Python 3.11+, Node.js 20+, and a Postgres database (a free [Neon](https://neon.tech) project works).

### 1. Backend: http://localhost:8000

```powershell
cd back
python -m venv .venv
.venv\Scripts\Activate.ps1          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env              # macOS/Linux: cp .env.example .env
# edit .env: set DATABASE_URL and AUTH_TOKEN_SECRET
uvicorn app.main:app --reload
```

To check that it's running, open http://localhost:8000/api/health. Interactive API docs are at http://localhost:8000/docs.

### 2. Frontend: http://localhost:3000

```powershell
cd front
npm install
npm run dev
```

Registration is closed by default and the site has no sign-up form. To create your account, set `ALLOW_REGISTRATION=true` in `back/.env`, restart the API, send `POST /api/auth/register` from http://localhost:8000/docs, then remove the setting and restart again.

Open http://localhost:3000, log in, and open **Investing** in the sidebar.

The frontend calls the API on port 8000 of the same host the page was opened from, so it also works from another device on your LAN. To point it somewhere else, set `NEXT_PUBLIC_API_BASE` (e.g. in `front/.env.local`).

## Configuration (`back/.env`)

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string, e.g. `postgresql://user:pass@host.neon.tech/db?sslmode=require`. The API refuses to start without it. |
| `AUTH_TOKEN_SECRET` | yes, in any shared setup | Secret used to sign login tokens. The default is for local development only. |
| `AUTH_TOKEN_TTL_SECONDS` | no | How long a login lasts. Default `604800` (7 days). |
| `ALLOW_REGISTRATION` | no | `true` lets `POST /auth/register` create accounts. Default `false`: it answers 403. |
| `CORS_ORIGINS` | no | Comma-separated allowed origins, or `*`. Defaults cover `localhost:3000/3001` and the LAN IP. |
| `APP_NAME`, `APP_VERSION` | no | Shown in `/health` and the API docs. |
| `WIKIDATA_CONTACT` | no | Library series: a URL or email put in the Wikidata User-Agent. Wikimedia allows 200 requests a minute to identified clients and only 10 to the rest. Defaults to this repository's URL. |
| `GOOGLE_BOOKS_API_KEY` | no | Library: adds Google Books to search and matching, which lists Ukrainian editions far better than Open Library. Free in Google Cloud console → APIs → Books API. Without it, Library uses Open Library plus Wikidata. |
| `TMDB_API_KEY` | no | Enables Cinematography search, posters and auto-filled genres / actors / studios. Free at themoviedb.org → Settings → API; a v3 API key or a v4 read access token both work. Without it, titles are added by hand. |

## Stock page

Click a stock on the Watchlist or a ticker on the Portfolio page to open `/investing/stock/<TICKER>`: price, key statistics, reported financials (about 5 quarters or 4 years, as Yahoo Finance gives them), company profile, analyst estimates, news and insider trades.

**Should I buy now?** shows three checks. *Your price* (against your strong-buy and may-buy levels) and *Room in the portfolio* (against the stock's target weight, otherwise its bucket's share and position limit; capped by your cash) are plain arithmetic in `compute_fit`, `back/app/investing/analysis.py`. *Analyze* adds Gemini's view of the company and its decision. The model can refuse a buy your rules allow, but a "buy" is rejected when the price is above your levels or there's no room. The latest review per stock is saved.

## AI chat

The button at the bottom right of every page opens a chat with Gemini about everything in the dashboard: "what do I need to do today", "did I like Interstellar", "what's planned for travel in 2027", "what's left to buy and how much is it", "how much money do I have". It answers in the language of the question and only reads: it can't change anything.

Every question goes with (`back/app/assistant/`):

- **the day**, worked out in code (`plan.py`): roadmap items due today, left from earlier days and coming in the next two weeks, workouts, the job search's week, habits. The roadmaps and the career plan are written in the frontend, so the page sends them with the question (`front/src/features/assistant/plan.ts`) and the server joins them with the saved progress;
- **what is open now** in every section (tasks, this year's and next year's goals, what you're watching and reading, the watchlist, what's left to buy, open applications) and rows that share words with the question (`sections.py`).

For the rest the model calls tools: `look_up` searches any section and returns rows with counts, averages and sums worked out in code; `find_film` asks TMDB about any title; `read_investments`, `read_money` and `get_stock` (up to 5 per message) bring the brokerage account, net worth with crypto, and any stock. On the Investing pages the account is in the data from the start, and on a stock page that company too. The account is reused for 2 minutes between questions; the sections are read afresh each time.

Your data is sent to Google's Gemini API to answer. The text of your CV isn't. The conversation lives in the browser tab (sessionStorage) and is not saved on the server.

Before an answer is shown, `back/app/investing/chat_check.py` checks its dollar amounts and percentages against the data and lookups, allowing for rounding, and flags tickers quoted with figures but no data. If something doesn't match, the model rewrites the answer once; a correct answer costs no extra request. A Gemini request that doesn't answer within a minute is given up and the next model tries.

## Interface language

The **EN / UA** switch in the header changes the whole interface. The choice is remembered in the browser. Your own data (titles, genres, notes, list and account names) stays as you entered it. Dates and numbers follow the chosen language.

English text is the key: components call `useT()` from `front/src/lib/i18n.tsx`, e.g. `t("Add task")` or `t("{n} titles", { n })`. The Ukrainian dictionary lives in `front/src/lib/i18n/` (`common.ts`, `media.ts`, `investing.ts`). A value can be an array of plural forms `[one, few, many]`, and a missing entry falls back to English.

## Theme, phone app and offline

- **Theme**: the account menu has **Auto / Light / Dark** (Auto follows the system, also when it switches at sunset). The choice is kept on the device. Dark works by swapping the colour variables in `front/src/app/globals.css` (`:root.dark`), so every page follows; chart lines keep their colours and the Must visit map stays light.
- **Install**: on a phone, *Add to Home Screen* (Safari) or *Install app* (Chrome) puts Olivia there with its icon, opening full screen (`front/src/app/manifest.ts`, icons drawn by `app/icons/[size]`).
- **Offline**: a service worker (`front/public/sw.js`, production builds only) keeps the pages and the last answer of every read. Without a network the app opens with what it loaded last and a bar says you're offline; saves aren't queued, so a change made offline is undone with the usual "could not save". The offline copy of your data is cleared on logout and login. Sign-in and Backup never go into it.
- **Loading**: each page shows grey placeholders in its own shape, a table for a table, columns for the task board, photos for Must visit (`front/src/components/skeletons/`), instead of a "Loading…" line, so nothing jumps when the data arrives.
- **Keyboard**: **Skip to content** is the first Tab stop; ⋯ menus and the account menu open on ↓ and move with ↑ ↓ Home End, Esc returns to the button; rows of the film and book tables open with Enter.

## Global search

The search box in the header (between the logo and the EN / UA switch; an icon on phones) opens with a click, **Ctrl K** / **⌘K** or **/**. It finds pages and subpages, your stocks (portfolio and watchlist), films and series, books (by title, original title or author), games, collection, tasks, improvements, purchases, places and Career applications, grouped and best match first; ↑↓ to choose, Enter to open. A film or book opens its edit window on its list page (`?open=<id>`); a game, collection line, improvement, purchase or place opens its page filtered to it (`?q=`). Lists are loaded when the search opens and kept for two minutes (`front/src/components/layout/global-search.tsx`).

## Backup

**Backup** in the account menu (`/backup`):

- **Download everything** saves every table that holds your data, your rows only, as one JSON file (no password hash, nothing shared between accounts).
- **Earlier versions**: before a save replaces a section's document, the version it replaces is copied to `document_history`, at most once every 10 minutes per section, keeping the last 30. That covers Tasks, Plans, Improvements, Roadmaps, Career, Purchases, Collecting, Must visit, Games, Cinematography, Library, Total and Crypto; the other Investing tables are only in the export. **Restore** puts a version back and keeps the one it replaces, so a restore can be undone the same way. Other open tabs of that section get the reload banner on their next save rather than writing their older copy back.

## Features: Investing

`/investing` opens **Overview**, which starts with **Needs attention**: rules you've broken (fees over your limit, return under your minimum, ETF share out of range, a position over its cap, holdings or net-worth groups drifting from target), opportunities (a stock in its buy zone, idle broker cash) and to-dos (record this month on Net worth, enter broker cash, record dividends). Each item links to the page that fixes it; the limits are editable under **Thresholds**.

The menu groups the pages: Overview, Portfolio, Watchlist and Calendar; then Operations and Analytics; then Crypto and Net worth; then Notes. **Investing pages** (`/investing/pages`, the button next to the Stocks tabs) shows every page as a tile with a live figure. **Reorder** there lets you drag tiles (or use arrows) to change the order inside each group, for the menu and the Stocks tabs alike. Page names, links and groups are defined once in `front/src/features/investing/nav.ts`.

### Net worth (`/investing/total`)

Net worth in one number, replacing a monthly spreadsheet:

- **Accounts:** Stocks and Crypto are live from the app; bank accounts and cash are typed in any currency and converted at official NBU rates (a rate can be overridden). Debts owed to you add, debts you owe subtract.
- **Mix vs goal:** stocks / savings / crypto share against editable goals (default 70 / 20 / 10), with how much the furthest-behind group needs.
- **History:** **Record &lt;month&gt;** stores today's net worth with its breakdown. A monthly chart, month-over-month change and year-end totals; older months can be typed in.

### Stocks

| Tab | Route | What it does |
|---|---|---|
| **Overview** | `/investing/dashboard` | Portfolio value and today's change; total return against money actually deposited; realized P&L; dividend income and beta. Heatmap (size = weight, color = today's move), today's movers, winners and losers, allocation by holding and industry, concentration risk, rebalance-to-target suggestions, capital history. |
| **Portfolio** | `/investing/holdings` | Holdings table with View/Edit modes, sorting, search, filters (winners, losers, off target) and totals. Expand a row for cost basis, buy/trim to target and Yahoo/Finviz links. **Import XLSX** and **Autofill names & industry**. |
| **Allocation rules** | `/investing/picking` | Buckets (ETF / REIT / Fund, Value / Blue chips) with their target share and position limit checked against the portfolio. Each stock gets a **Strong buy / May buy / Wait** signal from your buy zones, upside to price goals, and **Autofill fundamentals** (P/E, EPS, beta, yield). |
| **Operations** | `/investing/operations` | Two tabs; the old `/investing/activities` and `/investing/finance` redirect here, `?tab=funding` opens the second, and the tab you last had open is remembered. **Trades**: One trade log (newest first) with View/Edit modes, search, buy/sell and year filters, a summary of what's shown (repeated as a totals row under the log), the first 100 trades with **Show more**, a per-ticker breakdown and yearly totals. **Import XLSX** from a broker export. **Deposits & fees**: Deposits and all fees (refill + buy + sell commissions); net gain, annualized (XIRR) return, fees as % of deposits; current-year pace; **broker cash** (any currency, counted in current value, returns and XIRR) and a **dividends log** (gross, tax withheld, net USD at the payment date's rate; last 12 months vs the yield estimate); yearly summary; deposits vs buys. |
| **Analytics** | `/investing/analytics` | Yearly return vs the S&P 500 (SPY, dividends reinvested), value vs money invested, a year-by-year table, risk & income by holding (beta contribution, dividend income) and trading results by year. |
| **Calendar** | `/investing/calendar` | Earnings reports (before the open / after the close) and ex-dividend dates for holdings and the watchlist, grouped by day. Dividends expected in the next 30 days and 12 months for your shares, and dividend income by month. Dates come from Finviz. Future ex-dates are projected from each ticker's Yahoo dividend history and marked "≈ estimated". Holdings' events in the coming week also show in **Needs attention**. |
| **Notes** | `/investing/notes` | Investing rules with autosave, Write/Preview, and a panel of live numbers (ETF share, fees %, XIRR, largest position) to check the rules against. |

### Crypto (`/investing/crypto`)

One page, top to bottom:

- **Summary:** what the coins are worth now (and today's change), dollars spent on them, profit / loss.
- **Coins:** amount, price, value, average buy and P&L per coin. The amount is the sum of your buys, so nothing is typed in by hand (fees Binance takes in the coin aren't subtracted).
- **BTC / ETH split:** now vs your target, and how a deposit of any size should be split to get back to it.
- **Buys:** date, coin, amount, price, paid. Add a buy by hand (paid + price, the amount is worked out) or **Import from Binance**: Orders → Spot Order → Order History → Export, then pick the CSV. Only filled buys for USDT / USDC / FDUSD count; sells, cancelled and coin-for-coin orders are skipped. Orders are matched by number, so importing the same file again adds nothing, and a buy typed earlier (same coin, same day, about the same dollars) is replaced with the exact numbers from the file. The import saves right away.
- **Funding: UAH → USD** (folded): UAH paid, USD received, the rate, and the return on the dollars that arrived (exchange spread and fees count against it).

Every change saves right away. Older data (one row per date with BTC and ETH columns, coins typed by hand) is read as buys and kept in the stored document as it was.

### Importing holdings from a spreadsheet

On **Portfolio**, click **Import XLSX** and choose a `.xlsx` or `.csv` file. The header row needs these columns (case-insensitive):

| Ticker | Qty | Entry Price | Price | Value |
|---|---|---|---|---|
| AAPL.US | 3 | 162.462 | 342.84 | 1028.52 |

- Other columns (e.g. `Share (%)`, `Profit`, `Growth`) are ignored, because the app calculates them itself.
- A `.US` suffix is removed (`AAPL.US` becomes `AAPL`). Other exchange suffixes are kept.
- Tickers you already hold get new shares and prices. Name, target and industry are kept.
- New tickers are added as new rows.
- Holdings that aren't in the file are **kept** and listed so you can delete them yourself.
- Nothing is saved until you press **Save**. Imports, autofill and manual edits all stay unsaved until then. An amber banner and a warning when closing the tab protect unsaved changes.
- The old binary `.xls` format isn't supported; save the file as `.xlsx` first.

### Importing trades (Operations → Trades)

On **Operations → Trades**, click **Import XLSX** and choose a broker trade export with these columns:

| Trade# | Order# | Time | Ticker | Direction | Price | Quantity | Amount | Fee | Profit |
|---|---|---|---|---|---|---|---|---|---|
| 159553933 | 154766710 | 21.07.2021 20:31:12 | AMD.US | buy | 88.76 | 1 | 88.76 | €1.72 | $0 |

- **Currency exchanges** (`RUR/USD`, `EUR/USD`, any ticker with `/`) are skipped; they aren't stock trades.
- **No duplicates.** A trade is skipped if its Trade# was imported before, or if a hand-entered trade has the same direction, ticker, date and quantity with a price within 0.5%. Importing the same file twice adds nothing.
- **Currency:** `.US` tickers trade in USD; otherwise the currency of the Profit value is used (e.g. `₽0` means RUB). Fees and profits in another currency are converted to the trade's currency at that day's rate.
- **Names and categories** come from your existing trades for the same ticker first, then from Finviz.
- Rows that can't be read (bad date, unknown direction…) are listed by row number.
- As with holdings, nothing is saved until you press **Save**.

## Features: Cinematography

Your ratings of films, series, cartoons, animated series, anime and TV shows, replacing the Notion table. The category is called **Cinematography**, and its pages appear automatically.

- **Overview** (`/cinematography`): what to watch now. One strip of totals (titles, watched this year, average score vs IMDb, recommended), the series you're watching with their season progress, **What to watch tonight**, then **Coming up**, **New seasons out** and **Watch next** (the watchlist, highest IMDb rating first), your recommendations and AI picks. Each type's tab shows how many titles it holds.
- **Stats** (`/cinematography/stats`): one chip per year you have titles in, plus **All time**; it opens on the latest year and the choice stays in the address (`?year=2025`, `?year=all`). A year shows your **year in film**: titles, hours, average score and cinema visits against the year before, the best five, the discovery and the letdown of the year (your score far above or below IMDb), the genre and director of the year and every poster. A year can be **fixed** so later rewatches don't move titles out of it, or hidden. **All time** shows the charts for all titles or one type: you vs IMDb, time watched, titles and hours per year, your score distribution, release decades, top and best-rated genres, studios, and the titles you liked more or less than IMDb. `/cinematography/year` redirects here.
- **People** (`/cinematography/people`): your directors and actors with two or more watched titles, ranked by your average score, twelve at a time (**Show more**), each with their films you haven't seen yet from TMDB and one click to add one to the watchlist.
- **Coming up** (`/cinematography/upcoming`): new seasons and episodes of what you watch, premieres on your watchlist and new films in your franchises, grouped as this week, this month, then by month.
- **Films / Series / Cartoons / Animated series / Anime / TV shows** (`/cinematography/films`, `/series`, `/cartoons`, `/animated-series`, `/anime`, `/tv-shows`): a table (thumbs-up for recommended, Title, Genre, Status, Score, Year, Watched, Studio / distributor, Actors) or a poster grid. Every page except Films and Cartoons also has **Seasons** (watched up to season N out of those released, e.g. `4 / 5 +1 new`) and a **New seasons** filter. TV shows are reality, talk and game shows; Anime search puts Japanese animation first. Search, status and sort are always in view; genre, release year, year watched, recommended, in the cinema and new seasons sit behind **Filters**, and each one that is on shows as a chip you can remove (or **Clear all**). Sort by score, IMDb rating, year watched, release year, title or recently added. Each type remembers its filters, sort and view (table or posters) in the browser, and the filters are also in the address, so a filtered list can be bookmarked. A ticket next to the year marks a title seen in the cinema. Long lists show 100 titles, then **Show more**. Import, export and Fill from TMDB are in the **More** menu next to **Add**. **Edit** picks several titles at once: the thumbs-up column turns into checkboxes, and a click anywhere on a row, card or poster picks it (Shift-click picks a range, the box in the header all that pass the filters). Picked titles stay picked while you search for the next one; **Delete** in the bar at the bottom removes them together, with one **Undo**.
- **Tops** (`/cinematography/tops`): your own ranked lists (like the Notion page: Топ фільмів, Серії фільмів, Кращі злодеї…), with numbered slots that are either a title from your library (poster, your score, IMDb) or free text (a franchise, a character), plus a note. Edit to rename, add from a library search, drag or ↑↓ to reorder, or change the number of slots. **Recreate my Notion tops** fills them in from the old page. Below them, **Built from your ratings** has automatic tops by genre, actor, director, studio, decade or kind, and any of them can be copied into your lists.
- **IMDb Top 250** (`/cinematography/top-250`): the chart as a wall of posters, in colour for films you've watched (with your score) and grey for the rest; an amber dot marks the ones you plan to watch. Above it, how many you've seen in total, in the top 10, 50 and 100, and by decade (a decade is also a filter). Filter by watched, not watched or planned, search, sort by place, your score or year, or press **Pick a film for me** for a random one you haven't seen. A film opens with its description and one-click **Watched in 2026** (the current year), **Seen it before** (no year, so your year in film stays right) and **Add to watchlist**; ← → go to the next one. Films are matched to your library by IMDb or TMDB link, else by name and year. IMDb has no API for the chart, so the places are a dated copy (`back/app/cinema/top250_list.py`, the date is under the wall); ratings are refreshed daily, titles and posters come from TMDB.
- **Add**: search TMDB and pick a result. Poster, genres, actors, studios, director, runtime / seasons, description and TMDB rating are filled in, and you add your score, status, year watched and the ✓. You can also add a title by hand.
- **Import CSV / XLSX**: in Notion use ••• → Export → Markdown & CSV and upload the `.csv`. Recognised columns, in English or Ukrainian: Title / Назва, Genre / Жанр, Status / Статус (Переглянуто → Watched, and so on), Score / Оцінка, Year / Рік, View Year, Studio / Distributor, Actors / Актори, Season / Сезон (Notion's `1 - 6` means watched up to season 6), Notes, Type, and the checkbox column (even unnamed). Titles already in the list are skipped, and a preview shows what will be added.
- **Fill from TMDB**: matches imported titles by name and year, and adds posters plus missing genres, actors and studios. Your score, status, ✓ and notes are never touched. Optionally it replaces your genres, actors and studios with TMDB's.
- **IMDb rating**: the global IMDb rating and vote count for each title, in its own column and as a sort option. On Overview it's compared with your average. The IMDb ID comes from TMDB, and the rating from IMDb's free daily dataset (`title.ratings.tsv.gz`), cached in `back/.cache/` and refreshed once a day. Ratings update in the background when the list opens, so a title needs a TMDB link first (Add from search or Fill from TMDB). A wrong link can be fixed with **Wrong title? Re-match** in the edit window.
- **Seasons and dates**: when the list opens, series and planned titles are refreshed from TMDB once a day (seasons released, episodes per season, next episode, premieres), and other films once, for their franchise. This keeps `4 / 5 +1 new` current and fills **Coming up** and **New seasons out** on Overview.
- **Time watched**: films count their runtime; series count episodes × runtime for the seasons you've watched (all of them when marked watched). Stats shows the total and **Hours per year**; Overview shows this year's hours.
- **What to watch tonight** (Overview): a weighted random pick from your watchlist and the series you're watching, filtered by type, length and genre; better-rated titles come up more often.
- **AI picks** (Overview, needs `GEMINI_API_KEY`): Gemini reads your taste from your scores and suggests about 10 titles you haven't seen. Each is matched on TMDB and can be added to your watchlist in one click. The latest result is saved.
- **Achievements** (`/cinematography/achievements`): 22 achievements in six groups (titles, time, variety, scores, people, franchises). Each has bronze, silver and gold thresholds, a progress ring towards the next medal and a note like "12 more for silver". All of it comes from your library. Thresholds are in `front/src/features/cinema/achievements.tsx`.
- **Franchises** (on Achievements, under the medals; `/cinematography/franchises` redirects there): film series from TMDB collections that have at least one film in your library, shown as achievements. Each one gets a tier: Not started, Started, Halfway there, or Complete (gold). Each card has a progress ring, a sticker-album strip of the films with a one-click **+ Plan** for the ones you're missing, and the next announced part. The top of the page shows completed franchises, the next goal ("Complete 5 franchises") and franchise films watched.
- **Export CSV**: each page exports the titles shown (with the current filters), and Overview exports everything. The file imports back through **Import CSV / XLSX**.
- **Language**: TMDB data (titles, genres, descriptions) is in Ukrainian (`uk-UA`), with an English description when no Ukrainian one exists. Actor names come as TMDB stores them.
- **Saving**: every change (add, edit, ✓, delete, import) saves immediately.

## Features: Library

Books, comics, manga and magazines, replacing the Notion reading table. The category is called **Library** (slug `library`), and its pages appear automatically.

- **Overview** (`/library`): what to read now, the same shape as Cinematography's. One strip of totals (titles, read this year vs last year with pages, average stars, recommended and pages read in total), what you're reading now, **What to read next**, then **Up next** (Want to read, highest readers' rating first) and **Next in series** (the next book of each series you've started, closest to complete first, with **+ Want** for one not in your library), your recommendations, AI picks and **Export all to CSV**. Achievements and book series are on their own tabs.
- **What to read next** (Overview): a weighted random pick from Want to read, filtered by type, length (up to 200 / 350 / 500 pages) and genre; books with a higher readers' rating, and the ones you ticked, come up more often. **Start reading** moves it to Reading.
- **Stats** (`/library/stats`): one chip per year you finished something in, plus **All time**; it opens on the latest year and the choice stays in the address (`?year=2025`, `?year=all`). A year shows your **year in books**: titles read against the year before, pages, average stars, recommended, the best five, the discovery and the letdown of the year (your stars far above or below other readers'), the genre and author of the year and every cover. **All time** shows recently finished, books finished per year, star distribution, top genres and the authors you read most.
- **Export CSV** (Overview): the whole library, with the headers **Import CSV / XLSX** reads, so the file loads back.
- **Books / Comics / Manga / Magazines** (`/library/books`, `/comics`, `/manga`, `/magazines`): a table (thumbs-up for recommended, Title with the original title under it, Author, Genre, Status, Score, Readers' rating, Finished, Pages or Volumes, Published) or a cover grid. Your 1–5 score is a badge, darker for higher, like Cinematography's, and sits next to the readers' rating; the cover grid and the phone cards carry the same badge. Search, the status chips, the sort (with ↑↓ for its direction; Title, Author, Score, Finished, Pages and Published headers sort too) and Table / Covers are always on view; genre, year finished, recommended and **No details** wait behind **Filters**, and each one that's on shows as a chip with × next to **Clear all**. Filters, sort and view are remembered per type, and the filters are also in the address, so a filtered list can be bookmarked. Long lists show 100 titles, then **Show more**. **Edit** picks several to delete at once, as in Cinematography. **Import CSV / XLSX** and **Fill covers & details** sit in the **More** menu next to Add, with the number of books still without details on it. Each type's tab shows how many titles it holds. Sorts: score, date finished, title, author, published, pages, recently added. Comics and Manga track **volumes read / out**.
- **Add**: search by title or author, pick a result, and the cover, author, pages, year, publisher, description and readers' rating fill in. You can also add by hand.
- **Import CSV / XLSX** (Notion: ••• → Export → Markdown & CSV): recognises Title, Genre (`Jenre`) / Жанр, Status (Прочитано → Read, and so on), Score (`⭐⭐⭐⭐`, 1–5 or a 10-point score), Author / Автор, Finish date (`March 2, 2025`, ISO, `02.03.2025`), Pages, Volumes, Notes, Type and the checkbox column.
- **Fill covers & details**: matches by title and author on Open Library (plus Google Books with a key). Ukrainian titles are translated through Wikidata first ("Зелена миля" → *The Green Mile*); whatever is still unmatched gets a second try under the original title from Gemini ("Як насправді влаштований світ" → *How the World Really Works*). Catalogue study guides and summaries are never picked, and edition notes such as "(Korean Edition)" are dropped. The **No details** filter shows the books still without a match. Your score, status, date, ✓ and notes are never changed. A title with no match can be found from its edit window with the English title; a wrong match can be fixed with **Wrong book? Re-match**.
- **AI picks for you** (Overview): Gemini reads your taste from your scores (favourite genres and authors, how you score compared with the catalogue's readers) and suggests 10–12 books you haven't read. Each one is matched on Open Library / Google Books and can be added to Want to read in one click. Needs `GEMINI_API_KEY` and at least 5 scored books; the last answer is saved.
- **Achievements** (`/library/achievements`): 18 achievements in six groups (books, pages, variety, scores, authors, book series) with bronze, silver and gold thresholds, the same board as Cinematography's. Thresholds are in `front/src/features/library/achievements.tsx`.
- **Book series** (`/library/series`): series from Wikidata ("part of the series") that have a book in your library, as achievements, like Cinematography's franchises: Harry Potter 1–7, the Poirot novels, Sherlock Holmes. Each card has a progress ring, a sticker-album strip of the books in reading order (numbered series by number, the rest by publication) and **+ Want** for missing ones, filled from Open Library. Each book's Wikidata entity and series are looked up in the background (new books once, the rest monthly) and stored on the book; a series' book list is cached for a week.
- **Tops** (`/library/tops`): the same board as Cinematography's (your ranked lists plus automatic tops by genre, author, year read, decade published or kind).

## Features: Life

The **Life** category (slug `life`, `/life`) holds its pages in three groups, in the tabs and the menu alike: what you do day to day (**Tasks**, **Plans**, **Improvements**, **Roadmaps**), **Career**, then the long lists (**Purchases**, **Collecting**, **Must visit**, **Games**). Each of the day-to-day pages has one job, said in a line under the tabs, so a goal lives in one place: **Plans** is what you want from the year, without dates; **Roadmaps** is when and how, the one calendar; **Career** holds the job search's details; **Improvements** are habits and traits kept for good, without yearly numbers; **Tasks** are small things for today and tomorrow. `/life` opens Tasks. Each page is headed by its tab name with where things stand underneath (tasks in progress, goals done this year, places still to visit, applications sent…), and new vacancies worth a look show as a number on the Career tab. Improvements, Purchases and Must visit remember their search, filters and sort between visits, and keep the filters in the address. The pages are created as Life's default subcategories (`back/app/categories/router.py`, `front/src/features/life/nav.ts`). On Home, the Life card shows tasks to do, in progress, and games finished this year.

### Tasks

A simple task board at `/life/tasks`: **To do, Hold, In progress, Completed**. Type a title and press Enter to add a task to To do. Drag cards between columns or within one to reorder; hover a card for ‹ › (move without dragging), ✎ (rename, or double-click the title) and ✕ (delete). **Clear N completed** removes finished tasks. Every change saves immediately. A task can have a day, set next to the title when adding it or with the calendar button on its card (**Set a day** on a phone): it then shows on that day in the Roadmaps calendar and in **Today** on Home, to complete there; one left open stays in Today until it's done.

### Jobs

Front-end vacancies with relocation to the Netherlands, Norway and Denmark, a tab of Career at `/life/career/jobs`. Upload your CV as a PDF (only its text is kept, and it goes to Gemini for matching), press **Refresh vacancies**, and each one gets a match score, whether English is enough, and what the ad says about relocation. Give vacancies a status (Interesting, Applied, Interview, Rejected, Hidden); they survive refreshes.

Generic titles ("Software Engineer", "Product Engineer", "Developer") on company pages and EURES are kept when the ad names a modern front-end framework or TypeScript, marked *Front-end by the ad*; when the ad leans on a back-end stack they count as full-stack. Full-stack roles are collected too and shown with **Show full-stack** (off by default). A title that also names front-end work ("Fullstack Engineer - Java, React") counts as front-end. Full-stack ones are assessed by AI only while shown, judged by how much of the role is front-end.

Sources, in `back/app/jobs/sources.py`: career APIs of companies hiring in those countries, Norway's NAV (its English working-language filter), visajobs.xyz, the relocate.me sitemap and EURES for the Netherlands (its Dutch ads hide the employer). Indeed blocks servers and Jobindex's robots.txt forbids collecting, so neither is included. Add companies to the lists at the top of that file (`GREENHOUSE`, `ASHBY`, `LEVER`, `LEVER_EU`, `RECRUITEE`, `SMARTRECRUITERS`, `WORKABLE`).

Each refresh also checks companies against the official sponsor registers (`back/app/jobs/sponsors.py`): IND for the Netherlands and SIRI's fast-track list for Denmark. Norway has no such list. A match means the company can sponsor a visa, not that it will for that role, and no match doesn't rule it out.

### Games

A list of the games you've finished at `/life/games`: a title and the year you finished it (optional). Add one with the form at the top (the year defaults to this one). Sort **A–Z** or **By year** (grouped, newest first, games without a year last), search by title, and hover a row for ✎ (edit, or double-click) and ✕ (delete). Every change saves immediately.

### Career

The job search for a job in the Netherlands at `/life/career`, in five tabs. The plan runs from Monday 04.01.2027 (it began on 23.11.2026 and was moved to the new year whole, ticks kept), and the move isn't planned here until there is an offer:

- **This week**: the plan's week by today's date (goal and items to tick), the week's applications (counted from the Applications tab, with a quick add; messages to people, the mock interview and the Friday funnel are marked in the Sunday week review in Roadmaps), the learning topics of that week (from Roadmaps → AI learning and Fullstack), and the checkpoints (planned vs your numbers).
- **Weekly plan**: every week by phase, the weekly rhythm, and what to do without an offer by 28.03 (`front/src/features/life/career/plan.ts`).
- **Jobs**: the vacancy search described below.
- **Applications**: where you applied (company, wave, channel, stage, salary, sponsorship, notes), an IND register check per company, and the funnel against the guide's healthy rates. Marking a vacancy *Applied* on the Jobs page adds it here.
- **Cheat sheets**: the guide's scripts with a copy button, referral templates, your five STAR stories, the offer checklist and the rules (`guide.ts`).

Everything is one document per account (`GET/PUT /life/career`, each tab saving only its part; `POST /life/career/applications`, `POST /life/career/sponsors`). Each part has its own version: saves of different parts never block each other, but a change to a part that another tab saved since is refused with the reload banner instead of overwriting it.

### Collecting

What you collect at `/life/collection`, by category (Comics, Books, LEGO…). Each line has a status: **Collecting now** (yellow), **Collected** (green), **To decide** (plain) or **Declined** (red), plus an optional note, link, how many you have and a goal. A line can have sub-lines (an edition → its authors). Open a line to edit it and to add what to buy, with a price and link; **To buy** lists all of it across the collection with totals per currency. Filter by status or search. Every change saves immediately.

### Purchases

What you plan to buy and what you bought at `/life/purchases`, in lists (General, Tech, Books…), each item with its own currency.

- Each list shows what's still to buy first, with its planned price; the bought ones are folded under **Bought N** and show what you paid, with how far that was from the plan. A list with everything bought just says so.
- Tick an item by its circle; tap its title to edit it (price, link, category; the store and note behind **Store and note**). The **⋯** of a list renames it in place, sets the currency for new items, moves it or deletes it.
- The strip on top sums what's spent, what's still to buy and what you saved against the plan, per currency and in one currency at NBU rates. Still to buy includes what Collecting has left to buy.
- Search, **All / To buy / Bought** and **Filters** (by category) sit above the lists; a filter that's on shows as a chip, with **Clear all**. They're remembered and kept in the address (global search opens the page with `?q=`).
- **From Collecting** under the lists shows what Collecting still has to buy (the edition or volume, its line and category, price and link), read-only, with a link to edit it there.

One document per account (`GET/PUT /life/purchases`); **Import JSON** reads a Notion export.

### Must visit

Places and events at `/life/places`, in categories (masterpieces, architecture, nature, cities, festivals…), each with a picture and a one-line description from Wikipedia (the Ukrainian one on the Ukrainian page).

- Every place is a big picture in its category, visited or not. The circle on a picture marks it visited (this year); a visited one shows a green **✓ year** mark instead, which opens its panel. The **Where next / Been there** filter shows one or the other. Search, that filter, the sort and Cards / Map are always on view; country and **For a weekend** wait behind **Filters**, and the categories have their own row of chips. Filters, sort and view are remembered, and the filters are kept in the address. Only the year of a visit is kept, not a date or a diary.
- Tap a place for its panel: the big picture, Wikipedia's description and link, the distance from home, and whether and in which year you went. **Edit** there changes the name, location, category, picture or note, or deletes it.
- **Where I live** (an English Wikipedia article, such as *Amsterdam*) gives each place its distance as the crow flies, a **Closest first** sort and a **For a weekend** filter: places within 500 km.
- The strip on top counts visited places and your countries (**Mark all my countries** for the ones not on the list). **Maybe add to the list** is folded into one line; open it for ideas, and ask AI for ones that suit your list.
- **Map** shows the places (and the countries you've been to) wherever Wikipedia knows the coordinates; 🎲 **Where next?** picks a place still to go to among those shown.

One document per account (`GET/PUT /life/places`; `POST /life/places/images` for pictures and coordinates, `POST /life/places/ideas` for AI ideas).

### Plans

Goals for each year at `/life/plans`, the yearly notes from the phone (2020 onwards) moved into one place. Pick a year at the top; each shows how much of it is done, and past years look like an archive. The **⋯** next to the year holds its title, **Move unfinished to <next year>** and deleting. The 2027 roadmap that lived here moved to [Roadmaps](#roadmaps).

- **Checklist**: groups of goals (*Життя*, *Фінанси*, *Покупки*), each goal with optional sub-goals one level deep (*Для дому* → *Пилосос*); a goal with sub-goals shows how many of them are done. Chips at the top show every group's progress and jump to it; **Hide done** leaves only what's still open, and a group with everything done folds into one green line. An open goal that was also left open the year before is marked **from 2026**, or **year 3** and so on when it has been carried longer. Tick a goal by its circle; its **⋯** renames it in place, adds a sub-goal, moves it up, down or to another group, nests it under the goal above (or takes it out) and deletes it. **+ Goal** under a group adds goals one after another. Groups are renamed, moved and deleted from their own **⋯**.
- **Move unfinished to the next year** copies the goals still open (and the open sub-goals of a ticked category) into the next year, into groups of the same name, skipping goals already there. The year is created if it doesn't exist yet.
- **Paste from Notes**: copy a note on the phone and paste it. A line after an empty line with lines under it becomes a group, `✓` / `◦` lines come in ticked or not, and a first line like `2027` (or `2022 Привычки, здоровье`) sets the year and title. Notes drops the indentation, so the preview has → / ← to put a line under the one above before importing. Pasting into a year that has goals adds them after, or replaces them if you choose.

One document per account (`GET/PUT /life/plans`).

### Roadmaps

Long plans laid out as steps to tick at `/life/roadmaps`, one tab each, after a first tab that gathers them. They are all for 2027, so the year is in the page's title rather than in the tabs' names:

- **By month** (`/life/roadmaps`, the first tab): one month across all the roadmaps, so a month's work doesn't take four tabs. Pick a month at the top (this one is preselected and marked with a dot); under it is the month's progress with the same filters as a tab, and a section per roadmap with the items whose day (below) falls in the month, grouped by their topics, so the list and the calendar count the same items. Ticks are the same progress the tabs show. **N left from earlier months** opens what wasn't done on days before the month, grouped the same way. Under the progress, **If you see <month>'s plan through** (folds away, remembered on the device) says what the month gives: its results in a few lines, and the Improvements it completes or moves a step closer, with their status read live from Life → Improvements. **Mark achieved** (or **Start it** for one the month only begins) saves the status there. The months' results and links are written in `front/src/features/life/roadmaps/outcomes.ts`, naming Improvements by their ids; one deleted from the list is left out. A habit is completed in its third month (the first only starts it); one-off things are completed in the month they happen. **List / Calendar** (remembered on the device) switches to the month as weeks: each day shows how many items of each area it has left (Спорт 2, Життя 1…), and a click opens the day to tick its items (the same progress) or move one to another day with the date field; **Back to its day** undoes a move. Items are given days automatically (`schedule.ts`): spread in order over their topic's dates, each to the least busy day near its place, weekends only when the weekdays are fuller; a month's goals and habits kept all along (weight, mobility, the healthy plate) start in their first three weeks, a month's review is on its last day, and checks tied to a date (weight at the end of each quarter) keep it. Only the moved days are stored, as `days` in the progress document, so moving one item never shifts another. Each Sunday in the calendar carries **Week review** (with how many habits are still unmarked): the habits of that week (`habits.ts`, each with the months it runs, such as mobility from March; a habit is asked about only in a week it ran for at least four days, except that a habit started on 1 January, such as sleep, is reviewed already on 3 January) to mark **Kept** or **Missed**, with a warning on one missed two weeks in a row. The marks are stored as `weeks` in the same document. From a month's last day on, **<Month> review** under its progress lists what the month left undone, to carry on purpose rather than let it pile up: **→ <next month>** for one item or **Move all N** for the lot puts them on the least busy weekdays of the next month's first two weeks (stored as moved days, so the calendar shows them there), with **Undo** in the toast.
- **Year plan** (`/life/roadmaps/plans-2027`): the year month by month, moved from Plans: each month a topic in one of four stages, each step tagged with an area (Нідерланди, Здоровʼя, Фінанси…) and filterable by it. The job search is the main thing of every month until there is an offer (8–10 targeted applications, 5 messages to people and the Friday funnel as weekly habits all year, a mock interview a week until June with the answers recorded, then two a month, going through rejections). On the expected offer day, *Є офер: що перемикається* (a bonus, skipped without an offer) says what stops and what starts if it comes: applications, Romanian after A1 for Dutch, a shorter Fullstack, the cushion for the move. Its milestones are read from Career → Weekly plan (`OFFER`, the checkpoints and the weeks in `front/src/features/life/career/plan.ts`), so the target and dates are written only there: the start on 04.01, checkpoints on 31.01 and 07.03, 2–3 final rounds and the offer and negotiation in March (around 22.03), and widening the search if there is no offer by 28.03; the week-by-week tasks stay in Career, and nothing of the move (housing, papers, selling the car) is planned before that: it is added once the offer is there. The roadmaps start on 1 January, but not everything starts on it: sleep and water start on 1 January, the starts done alone at home (measurements, the level test, the training schedule and log, the warm-up, the Romanian app and deck, the plate rule) are pinned to 1–3 January, the job search, workouts, Romanian, fast food and AI learning start on Monday 4 January with Career's weeks, and cooking at home on Monday 11 January. January–April is the most active part of the search, with everything else kept to a minimum: January starts the job search and the base habits: workouts, sleep, fast food at most once a week, 2 litres of water, Romanian, and cooking at home three times a week from whatever is already known, while the kitchen and its basics are gathered; February, the hardest weeks of the search, adds only the skin routine, the screen limit, a dish a week and a Romanian conversation; mobility starts in March and Олівер's sessions in April. A light week for everything, 29.03–04.04, follows the first wave of the search and AI learning; books are checked each quarter instead of one a month. Romanian runs January–June; Dutch waits until there is an offer. Purchases, trips and the half marathon are bonuses. Олівер has an area of his own: three sessions a week with a task (scent work, search, commands) from April, a GI and teeth check-up in March with ours, and new places for his sessions in June. Clear speaking is part of the weekly mock interview (answers on a recording) until a talk at work in September, and critical thinking adds a weekly written decision from October, when new habits are allowed again. The learning steps (one a month: AI from January to March, about three items a week, then fullstack from April to October, its size decided in April by whether there is an offer: Node.js and HTTP, NestJS, the database and auth, tests and queues, deploy, and the CV) have an area of their own, *Навчання*, and sum up the AI learning and Fullstack roadmaps' topics. A step that sums up another roadmap (*Румунська: перевірка A1* → Romanian's A1 month, the learning steps → AI learning's and Fullstack's topics) ticks itself from it: done when all its must-have items there are done, in progress once one has started, and can't be clicked here.
- **AI learning** (`/life/roadmaps/learning`): AI for the job search, by topic in the order of Career → Weekly plan, from 4 January to 28 March at about three items a week: LLM basics, Claude Academy courses at your own pace (Claude Platform 101, tool use, building an MCP server and context by the end of February, evals in March; none of those the Academy is retiring), frontend system design in the last week of January (before the first technical rounds), AI in the product, RAG, quality, cost and safety, and an AI case for interviews; Python is a bonus that waits for the offer. It was Career's Learning tab: its progress came along under the same item ids (until Roadmaps saves its own, it is read from the career document).
- **What else is on the calendar.** Besides the roadmaps' items, a day has what repeats, on fixed weekdays while it runs (**Weekly rhythm**: applications Monday to Friday, messages to people on Tuesday and Thursday, a mock interview on Wednesday, the funnel and an evening without phones on Friday, cardio on Tuesday and Saturday, Romanian every day, home dinners, driving on Sunday…; the weekdays are in `roadmaps/habits.ts`), the steps of Career's weekly plan (`stepDay` in `career/plan.ts`, the same ticks as in Career) and the tasks given that day. The rhythm isn't carried over to the next day or counted in the month's progress: the Sunday review looks at the week. Habits kept all day long (sleep, water, screen time) are only in that review.
- **Fullstack** (`/life/roadmaps/fullstack`): Node.js and NestJS after AI learning and the light week, from 5 April to 10 October, a topic every two to four weeks: the Node.js runtime, HTTP and REST without a framework, NestJS (basics, then guards, interceptors, filters, Swagger), PostgreSQL with an ORM and migrations, auth, tests, WebSockets, queues and cache, Docker, CI and deploy, and readiness for fullstack interviews. One project runs through it: a NestJS API behind the Next.js app, with an AI feature streamed over SSE. Both learning roadmaps count under *Навчання* in the calendar.
- **Sport** (`/life/roadmaps/sport`): three whole-body strength workouts a week all year with two adjustable dumbbells (up to 15 kg) and body weight, from 4 January, and body weight slowly up from 78 to 80 kg. Workouts A and B take turns on Monday, Wednesday and Friday (A–B–A one week, B–A–B the next), in four stages: base, volume, strength, muscle; each is twelve weeks and a control week with half the sets and the level test on its Friday (2 April, 2 July, 1 October, 31 December). **Workouts** at the top of the tab shows any week day by day (strength, cardio, rest) with the sets and repetitions its stage asks for, rests, cues, the progression rules, the starting weights from the level test of 2 January (15 push-ups, a 5 kg row × 20, 10 Bulgarian squats a leg, a 39-second plank) in the first two weeks and each test's goals; from stage 2 an optional skill follows Monday's and Friday's workouts; the calendar has every workout on its day, and it opens there and on Home. It all follows from the date (`training.ts`); **Mark workout done** is stored with Sport's ticks, and the tab counts the stage's 36. Weights go in your own log. The two days between are cardio: walks or a bike at first, runs from April (5 km, then a 10 km race in September, the half marathon in October as a bonus), indoors in November and December with 8,000 steps a day. Weighing in is on Monday, Wednesday and Friday mornings, cardio on Tuesday and Saturday with what to do that day, and an outdoor pull-up bar on Saturdays from May to August, daily mobility from March. Each thing is in one place: the weekly rhythm (three strength workouts, two cardio, weighing in) is a habit in the Sunday review, two strength workouts counting as a week kept; sets and lighter weeks are on the workout; the steps are only what is done once (tests, skills, races). In the year plan each month has one step with all its workouts by day, which ticks itself once five of six are done.
- **Cooking** (`/life/roadmaps/cooking`): from almost nothing: cooking at home three times a week as a habit from 11 January, a kitchen kit in January with the knife, boiling and an omelet, the rest of the first five dishes from February with the techniques they teach, a weekly menu and meal prep from March, the healthy plate, and 15+ dishes by the end of the year.
- **Romanian** (`/life/roadmaps/romanian`): from zero to A1 and A2 basics in the first half of 2027, to talk with people: 20 minutes a day plus a conversation each week from February, a month of grammar and topics at a time, an A1 check in April (with an offer, Romanian pauses there for Dutch), 10 minutes a day in May (the peak of final interviews), and a summary at the end of June.

Click an item once for *in progress*, twice for *done*, a third time to clear it. **Now** marks the topic whose dates include today; **Must-have only** and **Hide done** filter the list. The roadmaps themselves are written in `front/src/features/life/roadmaps/*.ts`; only the progress is stored (`GET/PUT /life/roadmaps`, one document per account). **Home** shows **Today**: the items of today's day in the calendar from all the roadmaps, to tick there (or, on a day with none, the next day that has some, such as 1 January while it's still 2026), the strength workout on training days, the tasks for the day, the job search's steps and the weekly rhythm, how many are left from earlier days, the week review on Sundays, and a link that opens the calendar.

## Deploy (Vercel)

`vercel.json` deploys the repo as one Vercel project with two services:

- **front** (`front/`, Next.js): serves every path except `/api/*`.
- **back** (`back/`, FastAPI, entrypoint `app.main:app`): serves `/api/*`. Vercel passes the full path through, so all API routes are mounted under `/api` (locally too: `http://localhost:8000/api/...`).

The browser calls the API on the same domain (`/api`), so no CORS setup is needed in production. Locally, a page served on port 3000/3001 calls `http://<same host>:8000/api`. `NEXT_PUBLIC_API_BASE` overrides both.

Set these environment variables in the Vercel project: `DATABASE_URL`, `AUTH_TOKEN_SECRET`, and optionally `TMDB_API_KEY` and `GOOGLE_BOOKS_API_KEY`. On Vercel, the IMDb ratings cache is written to `/tmp` (or `OLIVIA_CACHE_DIR`). Requests are limited to 4.5 MB, which matters only for imports. The API runs in `fra1` (Frankfurt, `regions` in `vercel.json`), next to the Neon database in eu-central-1: a database in another region adds a round trip across the ocean to every query. Move both together. Run both services together locally with `vercel dev`.

## Project structure

```
back/
  app/
    main.py              # FastAPI app, settings, CORS, DB pool
    db.py                # connection pool + CREATE TABLE IF NOT EXISTS schema
    auth/                # register / login / me, token signing
    categories/          # sidebar categories and subcategories
    cinema/              # /cinema endpoints: titles, TMDB search/details/match, Notion import
    tasks/               # /tasks endpoints: the task board (GET/PUT)
    plans/               # /life/plans endpoints: yearly checklists (GET/PUT)
    roadmaps/            # /life/roadmaps endpoints: progress of the roadmaps (GET/PUT)
    library/             # /library endpoints: books, Open Library / Google Books / Wikidata lookup, Notion import, series, AI picks
    investing/
      router.py          # all /investing endpoints + market data fetchers
      schemas.py         # request/response models
  requirements.txt
front/
  src/
    app/                 # Next.js routes (investing/*, login, c/[slug], …)
    features/investing/  # charts, dashboard widgets, nav (page names/links), stats helpers
    features/cinema/     # Cinematography nav, types, dialogs, tags/poster UI
    features/library/    # Library nav, types, dialogs, stars UI
    features/shared/     # Tops board, bar charts and achievements shared by Cinematography and Library
    state/               # React context stores (auth, categories, investing, crypto, broker, cinema, library)
    lib/api.ts           # fetch wrapper (base URL, auth header, JSON / FormData)
```

## API overview

All endpoints are under the `/api` prefix (e.g. `/api/investing/holdings`); the paths below omit it. All `/investing/*` and `/categories/*` endpoints need an `Authorization: Bearer <token>` header from `/auth/login`. Investing data is stored per user, mostly as one JSON document per section.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Categories | `GET /categories` (creates the four built-in sections on first use), `GET /categories/{id}/subcategories`, `GET /categories/subcategories`, `PUT …/reorder` |
| Imports | `POST /investing/holdings/import`, `POST /investing/activities/import` (parse a file and return rows; nothing is saved) |
| Market data | `GET /investing/quotes`, `/profiles`, `/fundamentals` (all `?tickers=`), `GET /investing/benchmark?symbol=SPY`, `GET /investing/rates`, `GET /investing/metrics` |
| Cinematography | `GET/PUT /cinema`, `GET /cinema/search?q=&kind=`, `GET /cinema/details?media=&tmdb_id=`, `GET /cinema/match?title=&year=&kind=`, `POST /cinema/match-many`, `POST /cinema/imdb-ratings`, `POST /cinema/import`, `GET /cinema/top250` |
| Library | `GET/PUT /library`, `GET /library/search?q=&kind=`, `GET /library/details?source=&source_id=`, `POST /library/match-many`, `POST /library/import`, `POST /library/wikidata`, `POST /library/series?lang=`, `GET/POST /library/ai?lang=` |
| Home | `GET /home/summary?year=` (the section cards’ numbers) |
| Backup | `GET /backup/export` (all your data as one JSON), `GET /backup/history`, `POST /backup/history/{id}/restore` |
| Tasks | `GET/PUT /tasks` |
| Games | `GET/PUT /games` |
| Career | `GET/PUT /life/career`, `POST /life/career/applications`, `POST /life/career/sponsors` |
| Collecting | `GET/PUT /life/collection` |
| Purchases | `GET/PUT /life/purchases` |
| Must visit | `GET/PUT /life/places`, `POST /life/places/images`, `POST /life/places/ideas` |
| Plans | `GET/PUT /life/plans` |
| Roadmaps | `GET/PUT /life/roadmaps` |
| Jobs | `GET /life/jobs`, `POST /life/jobs/refresh`, `POST /life/jobs/score`, `POST/DELETE /life/jobs/cv`, `PATCH /life/jobs/{id}` |
| Sections | `GET/PUT` on `/investing/holdings`, `/refills`, `/activities`, `/capital-entries`, `/picking`, `/notes`, `/crypto` (+ `POST /investing/crypto/import` for a Binance CSV), `/total`, `/broker` (cash, dividends, attention thresholds) |

## Market data notes

- **Quotes** are fetched from Yahoo's v8 chart endpoint, all tickers at the same time. If Yahoo has no price, the app falls back to Stooq, then CoinGecko for crypto. Prices are cached briefly in memory.
- **Beta and dividend yield** are averages weighted by each holding's share of the portfolio, using Finviz data. A ticker with no data is left out of the average rather than counted as 0. A stock that pays no dividend counts as 0% yield.
- **Names, industries and fundamentals** come from Finviz: sector for stocks, `ETF · <category>` for funds, plus P/E, EPS, beta and yield. Lookups are cached (fundamentals 1 h, names 24 h; failures are retried after 5 min).
- **Benchmark:** S&P 500 yearly total returns come from Yahoo's monthly adjusted closes for SPY (cached 6 h); the current year is year-to-date.
- **Exchange rates:** the Net worth page uses official National Bank of Ukraine rates (cached 3 h). Trade imports convert fees/profits with Frankfurter rates for the trade date.
- **The portfolio page doesn't wait for quotes.** Saved holdings show immediately and live prices are applied when they arrive, so a slow or unavailable data provider never hides your portfolio.
- These are unofficial public sources. If a provider changes its page or API, the related numbers show `—` until the parser is updated in `back/app/investing/router.py`.

## Development notes

- **Lint, type checks and tests:** `npm run lint`, `npx tsc --noEmit` and `npm test` (Vitest) from `front/`.
- **Next.js version:** this project uses Next.js 16, which differs from older versions. See `front/AGENTS.md` and the bundled docs in `front/node_modules/next/dist/docs/`.
- **Auto-reload on Windows:** `uvicorn --reload` sometimes misses file changes. If a new endpoint returns 404, restart the server.
- **Cinema extras:** *Coming up* lists new seasons and episodes of series you watch, premieres on your watchlist and new films of franchises you've started (TMDB dates, refreshed daily). *Year in film* sums up a year by the year you watched: count, hours, best five, discovery and letdown against IMDb, genre and director of the year, every poster. *People* ranks directors and actors by your scores and lists their films you haven't seen (`POST /cinema/people`, cached a week). Marking something watched without a score asks "How was it?" with a score and an optional sentence.
- **Shared cache:** slow public answers (book series from Wikidata, film collections from TMDB) are kept in the `api_cache` table (`back/app/cache.py`) behind the in-memory caches, so a restart or a new Vercel instance doesn't pay the wait again. It never holds anyone's own data.
- **Saving:** most sections are one document per account, saved whole on every change (`back/app/documents.py`, `front/src/lib/use-saved-doc.ts`). A save made from a version older than the saved one gets `409` and the reload banner. If a page's data failed to load, nothing is saved from it (it would replace the saved list with an empty one): the page says so and asks for a reload.
- **Deleting** doesn't ask first: the item, list, group or year goes at once and a toast offers **Undo** for six seconds (`front/src/lib/undo.ts`). Undo puts back the document from just before; a later change on that page withdraws the offer, so it never wipes newer edits. Career applications and Crypto rows are put back one row at a time instead. Leaving the page closes the toast. Older mistakes can be undone from **Backup**.
- **Investing data** is loaded on the home page and `/investing` pages only (or when the search opens); Cinema, Library and Life pages skip it.
- **Logs:** the app writes its own lines under `olivia.*` to stderr (Vercel's runtime logs): requests slower than 3 s (`olivia.slow`), outside sources that failed and why, once a minute per source (`olivia.sources`, e.g. `Yahoo quotes failed: timed out`), and each daily jobs run's outcome (`olivia.jobs`).
- **Login limits:** 5 failed logins per email and 30 per address within 15 minutes, then `429` until the window ends (`back/app/auth/limits.py`). Counts are kept in Postgres, as hashes.
