@AGENTS.md

# Frontend (Next.js 16)

## Layout

- `src/app/…`: routes. Pages are `"use client"` and wrapped in `<RequireAuth>`.
- `src/features/<section>/`: section code: `nav.ts` (tabs), `types.ts` (types + pure helpers), dialogs, charts.
  Shared pieces live in `features/shared/` and `components/layout/`.
- `src/state/*-store.tsx`: React context stores for big sections (investing, cinema, library…). Smaller Life pages
  load and save their own document with `useSavedDoc` (`lib/use-saved-doc.ts`; see `app/life/purchases/page.tsx`).
  Don't hand-roll that load/save: it also blocks saves until the document has loaded, so a failed load can't
  overwrite the saved one with an empty list.
- `src/lib/api.ts`: the only way to call the backend. It handles base URL, auth header, timeouts, `X-Base-Version`,
  401 → logout event and 409 → conflict banner. Never call `fetch` for the API directly.
- `src/lib/features.ts`: switches to hide whole sections.

## i18n (EN / UA)

- Every visible string goes through `const t = useT()`: `t("Add task")`, `t("{n} items", { n })`.
  The English text is the key.
- Add the Ukrainian translation to the matching dictionary in `src/lib/i18n/` (`common.ts`, `media.ts`,
  `investing.ts`, `pages.ts`). Plurals: UK value is `[one, few, many]`, and the English forms go in `EN_PLURALS` (`uk.ts`).
- Dates/numbers are formatted with `useLocale()`. User data (titles, notes, names) is never translated.

## Styling

Tailwind 4 utility classes inline. Colours and shadows are tokens in `@theme` in `app/globals.css`: never write a
hex value in a class (`text-[#…]`). Warm neutrals: text `text-ink` / `ink-2` / `muted` / `subtle` (darkest to
lightest; `subtle` is the lightest grey allowed for readable text), surfaces `bg-surface` / `background` / `sunken` /
`well`, `paper` for text on ink, `accent` for links and selection, `shadow-card` for cards, plus `border-black/5`–`/10`
and `rounded-2xl` cards. `faint` and `line-strong` are for placeholders, disabled controls, dots and rules only.
Series colours of charts and maps set from JS (SVG attributes, Leaflet) stay literal there; their neutrals don't (see
Dark theme below). Reuse class constants like `card`,
`field`, `btn`, `chip` from nearby pages or `lib/filter-classes.ts` instead of inventing new looks. Must work on a
phone: inputs at least 16px (iOS zoom), tables usable when narrow.

Icons are the stroke SVGs in `components/layout/icons.tsx` (`inlineIcon` for one on a text line), never emoji.
Emoji are fine only as user data (page icons, place categories). Labels and table heads are sentence case, not
tracked capitals, and a page title has no small label above it.

Dark theme: `:root.dark` in `globals.css` swaps the token values, `white`/`black` and Tailwind's colour scales, so
classes need no `dark:` variants. Two exceptions keep their colour in both themes: `text-on-strong` for text on a
strong colour (instead of `text-white`) and `scrim` for dimming behind dialogs or over photos (instead of `bg-black/40`).
SVG drawn in JS takes neutrals as classes (`className="fill-subtle"`), not `fill="#…"`, so charts follow the theme.

## UX conventions

- While a page's data loads, show a skeleton in the shape of that page (`components/skeletons/`, built from the parts in
  `components/skeleton.tsx`), not a "Loading…" line and not another page's skeleton. Changing a page's layout means
  changing its skeleton too.
- Deletes don't ask first: use `editWithUndo` from `useSavedDoc` (or `offerUndo` + `putBack` from `lib/undo.ts`).
- Saved data shows immediately; live/slow data (quotes, AI, TMDB) fills in after it arrives with a loading state,
  and an error never hides the user's own data.
- Text links that come from user data render only if `http(s)://`.
- Small preferences (chosen currency, filters) persist in `localStorage` under an `olivia.<section>.<what>` key.

## Checks

`npx tsc --noEmit`, `npm run lint` and `npm test` must pass (CI also runs `npm run build`). Tests are Vitest, next to
the code as `*.test.ts`, for plain logic only (sums, dates, the save rules in `lib/api.ts`), not for pages. `react-hooks/set-state-in-effect`
is a known warning in stores. Don't add new warnings elsewhere.
