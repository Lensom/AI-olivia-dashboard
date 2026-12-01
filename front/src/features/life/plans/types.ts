/** Life → Plans (back/app/plans/router.py): a checklist of goals per year, and for some years a month-by-month roadmap.
 *  The roadmap's steps are ticked on their own: they are not linked to the checklist's goals. */

export type SubItem = { id: string; text: string; done: boolean };
export type Item = SubItem & { children: SubItem[] };
export type Group = { id: string; title: string; items: Item[] };

export type Area = { key: string; name: string; color: string };
export type Stage = { month: number; title: string };
export type Step = { id: string; text: string; area: string; done: boolean };
export type Month = { title: string; steps: Step[] };
export type Roadmap = { lead: string; finish: string; areas: Area[]; stages: Stage[]; months: Month[] };

export type Year = { id: string; year: number; title: string; groups: Group[]; roadmap: Roadmap | null };
export type Plans = { years: Year[] };

export const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "") : `${Date.now()}${Math.random().toString(36).slice(2, 8)}`;

export const emptyRoadmap = (): Roadmap => ({ lead: "", finish: "", areas: [], stages: [], months: Array.from({ length: 12 }, () => ({ title: "", steps: [] })) });

export const sortYears = (years: readonly Year[]) => [...years].sort((a, b) => b.year - a.year);

/** Done and total for a checklist: every goal and every sub-goal counts as one. */
export function checklistCount(groups: readonly Group[]) {
  let done = 0;
  let total = 0;
  for (const g of groups)
    for (const i of g.items)
      for (const x of [i, ...i.children]) {
        total++;
        if (x.done) done++;
      }
  return { done, total };
}

export function stepsCount(steps: readonly Step[]) {
  return { done: steps.filter((s) => s.done).length, total: steps.length };
}

export const roadmapCount = (r: Roadmap) => stepsCount(r.months.flatMap((m) => m.steps));

export const percent = ({ done, total }: { done: number; total: number }) => (total ? Math.round((done / total) * 100) : 0);

/** A colour safe for a style attribute; anything else is the neutral grey. */
export const safeColor = (c: string) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : "#8f8676");

// ---- Paste from Notes: plain lines, a heading per block, nested lines indented ----

const CHECKED = /^(?:[-*•]\s*)?(?:\[[xX]\]|☑|✅|✓|✔|●)\s*/;
// "◦" is how Notes copies a checklist line, ticked or not.
const UNCHECKED = /^(?:[-*•]\s*)?(?:\[ \]|☐|◯|○|◦|▫|▪|‣|⁃)\s*/;
const BULLET = /^[-*•]\s+/;

/**
 * Text copied from a note: a line after an empty line (or the first one) that has lines under it is a heading;
 * lines starting with spaces or a tab belong to the line above. Notes drops the ticks when copying, so "[x]", "☑"
 * or "✓" at the start of a line mark it done, for anyone who wants to keep them. A first line that is only the
 * year (or "2022 Habits, health") is taken as the year and the note's title.
 */
export function parseNote(text: string): { year: number | null; title: string; groups: Group[]; lineOf: Record<string, number> } {
  const lines = text.replace(/\r/g, "").split("\n");
  let year: number | null = null;
  let title = "";
  const groups: Group[] = [];
  // Which pasted line each goal came from: the preview indents a line by editing the text itself.
  const lineOf: Record<string, number> = {};
  let group: Group | null = null;
  let afterBreak = true;
  let first = true;

  for (let n = 0; n < lines.length; n++) {
    const raw = lines[n].replace(/ /g, " ");
    if (!raw.trim()) {
      afterBreak = true;
      continue;
    }
    const indented = /^(\t| {2,})/.test(raw);
    let content = raw.trim();

    if (first) {
      first = false;
      const m = content.match(/^((?:19|20|21)\d\d)\b[\s:.,–-]*(.*)$/);
      if (m) {
        year = Number(m[1]);
        title = m[2].trim().slice(0, 150);
        afterBreak = true;
        continue;
      }
    }

    // "2022" then "Habits, health, improvements" on its own line: that line is the title, not a heading.
    if (year != null && !title && !groups.length && !indented && !lines[n + 1]?.trim()) {
      title = content.slice(0, 150);
      afterBreak = true;
      continue;
    }

    const md = content.match(/^#{1,6}\s+(.*)$/);
    const ticked = CHECKED.test(content);
    const box = ticked || UNCHECKED.test(content);
    const nextFilled = n + 1 < lines.length && !!lines[n + 1].trim();
    const heading = !!md || (!indented && !box && (content.endsWith(":") || (afterBreak && nextFilled)));
    afterBreak = false;

    if (heading) {
      content = (md ? md[1] : content).replace(/:$/, "").trim();
      group = { id: newId(), title: content.slice(0, 150), items: [] };
      groups.push(group);
      continue;
    }
    content = content.replace(CHECKED, "").replace(UNCHECKED, "").replace(BULLET, "").trim().slice(0, 500);
    if (!content) continue;
    if (!group) {
      group = { id: newId(), title: "", items: [] };
      groups.push(group);
    }
    const last = group.items[group.items.length - 1];
    const id = newId();
    lineOf[id] = n;
    if (indented && last) last.children.push({ id, text: content, done: ticked });
    else group.items.push({ id, text: content, done: ticked, children: [] });
  }
  return { year, title, groups: groups.filter((g) => g.items.length || g.title), lineOf };
}

// ---- Roadmap JSON: this page's export, or one written by hand ----

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const key = (v: unknown) => (typeof v === "string" ? v.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) : "");

/**
 * `{lead, finish, areas: [{key, name, color}], stages: [{month, title}], months: [{title, steps: [{text, area, done}]}]}`
 * with months January first. Returns null when there are no months to read.
 */
export function readRoadmap(data: unknown): Roadmap | null {
  const d = data as Partial<Record<keyof Roadmap, unknown>> | null;
  if (!d || typeof d !== "object" || !Array.isArray(d.months) || !d.months.length) return null;
  const areas = (Array.isArray(d.areas) ? d.areas : [])
    .map((a: { key?: unknown; name?: unknown; color?: unknown }) => ({ key: key(a?.key), name: str(a?.name, 60), color: safeColor(str(a?.color, 7)) }))
    .filter((a) => a.key && a.name)
    .slice(0, 30);
  const stages = (Array.isArray(d.stages) ? d.stages : [])
    .map((s: { month?: unknown; title?: unknown }) => ({ month: Number(s?.month), title: str(s?.title, 150) }))
    .filter((s) => Number.isInteger(s.month) && s.month >= 0 && s.month <= 11 && s.title)
    .slice(0, 12);
  const months = emptyRoadmap().months.map((empty, i) => {
    const m = (d.months as { title?: unknown; steps?: unknown }[])[i];
    if (!m || typeof m !== "object") return empty;
    const steps = (Array.isArray(m.steps) ? m.steps : [])
      .map((s: { text?: unknown; area?: unknown; done?: unknown }) => ({ id: newId(), text: str(s?.text, 300), area: key(s?.area), done: s?.done === true }))
      .filter((s) => s.text)
      .slice(0, 100);
    return { title: str(m.title, 60), steps };
  });
  return { lead: str(d.lead, 1000), finish: str(d.finish, 300), areas, stages, months };
}

/** The roadmap as readRoadmap takes it, without ids: to edit the areas or stages by hand and import it back. */
export const exportRoadmap = (r: Roadmap) => ({
  lead: r.lead,
  finish: r.finish,
  areas: r.areas,
  stages: r.stages,
  months: r.months.map((m) => ({ title: m.title, steps: m.steps.map(({ text, area, done }) => ({ text, area, done })) })),
});

/** "Січень", "January": month names from the browser, not the dictionary. */
export const monthName = (i: number, locale: string) => {
  const s = new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-US", { month: "long" }).format(new Date(2000, i, 1));
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Indents or un-indents one pasted line: a leading tab makes it a sub-goal of the goal above it. */
export function shiftLine(text: string, line: number, indent: boolean): string {
  const lines = text.replace(/\r/g, "").split("\n");
  if (line < 0 || line >= lines.length) return text;
  const bare = lines[line].replace(/^[\t  ]+/, "");
  lines[line] = indent ? `\t${bare}` : ` ${bare}`;
  return lines.join("\n");
}

// ---- Carrying over what wasn't done ----

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The unfinished part of a checklist, with new ids: goals not done, and under each only the sub-goals not done.
 * A category ticked off while something under it is still open comes along unticked, with just the open part.
 */
export function unfinished(groups: readonly Group[]): Group[] {
  return groups
    .map((g) => ({
      id: newId(),
      title: g.title,
      items: g.items
        .map((i) => ({ ...i, children: i.children.filter((c) => !c.done) }))
        .filter((i) => !i.done || i.children.length)
        .map((i) => ({ id: newId(), text: i.text, done: false, children: i.children.map((c) => ({ id: newId(), text: c.text, done: false })) })),
    }))
    .filter((g) => g.items.length);
}

/** Adds goals into a checklist: into the group with the same title when there is one, skipping goals already in it. */
export function mergeGroups(target: readonly Group[], incoming: readonly Group[]): { groups: Group[]; added: number } {
  const groups = target.map((g) => ({ ...g, items: [...g.items] }));
  let added = 0;
  for (const g of incoming) {
    const into = groups.find((x) => sameText(x.title, g.title));
    if (!into) {
      groups.push(g);
      added += g.items.length;
      continue;
    }
    for (const i of g.items) {
      if (into.items.some((x) => sameText(x.text, i.text))) continue;
      into.items.push(i);
      added++;
    }
  }
  return { groups, added };
}

/** Whether a month of a year is over, so what's left in it is overdue. */
export const isPast = (year: number, month: number, now: Date) => year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth());

/** Moves steps (all unfinished ones, or the given ones) from a month to the next; December's stay put. */
export function moveToNextMonth(r: Roadmap, month: number, ids?: readonly string[]): Roadmap {
  if (month >= 11) return r;
  const moving = r.months[month].steps.filter((s) => !s.done && (!ids || ids.includes(s.id)));
  if (!moving.length) return r;
  const gone = new Set(moving.map((s) => s.id));
  return {
    ...r,
    months: r.months.map((m, i) => (i === month ? { ...m, steps: m.steps.filter((s) => !gone.has(s.id)) } : i === month + 1 ? { ...m, steps: [...m.steps, ...moving] } : m)),
  };
}

/** A goal is finished when it's ticked and nothing under it is still open. */
export const isFinished = (i: Item) => i.done && i.children.every((c) => c.done);

/** For matching a goal across years: case, spacing, apostrophes and trailing punctuation don't count. */
const goalKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/[ʼ’'`]/g, "'")
    .replace(/\s+/g, " ")
    .replace(/[\s.,;:!]+$/, "")
    .trim();

/**
 * For each open goal of a year, how many years in a row before it the same goal was there and left open:
 * 1 means it came from last year, 2 that this is its third year. Goals and sub-goals both count.
 */
export function carriedOver(years: readonly Year[], year: number): Map<string, number> {
  const openIn = new Map<number, Map<string, boolean>>();
  for (const y of years) {
    const m = new Map<string, boolean>();
    for (const g of y.groups) for (const i of g.items) for (const x of [i, ...i.children]) m.set(goalKey(x.text), (m.get(goalKey(x.text)) ?? false) || x.done);
    openIn.set(y.year, m);
  }
  const out = new Map<string, number>();
  for (const key of openIn.get(year)?.keys() ?? []) {
    let n = 0;
    while (openIn.get(year - n - 1)?.get(key) === false) n++;
    if (n) out.set(key, n);
  }
  return out;
}

export const carriedKey = goalKey;
