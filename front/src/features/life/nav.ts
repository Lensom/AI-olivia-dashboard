/**
 * Life pages: names and order shared by the sidebar, tabs and the backend defaults (back/app/categories/router.py).
 * Three groups, each starting with `groupStart`: what you do day to day, the job search, then the long lists.
 */
export const LIFE_PAGES: { slug: string; label: string; groupStart?: boolean }[] = [
  { slug: "tasks", label: "Tasks" },
  { slug: "plans", label: "Plans" },
  { slug: "improvements", label: "Improvements" },
  { slug: "roadmaps", label: "Roadmaps" },
  { slug: "career", label: "Career", groupStart: true },
  { slug: "purchases", label: "Purchases", groupStart: true },
  { slug: "collection", label: "Collecting" },
  { slug: "places", label: "Must visit" },
  { slug: "games", label: "Games" },
];

/**
 * Life's menu in the order above, whatever order the rows were saved in (menus created before the groups keep
 * their old order in the database). Pages of your own follow as a group of their own.
 */
export function lifeNavOrder<T extends { slug: string }>(subs: T[]): (T & { groupStart: boolean })[] {
  const rank = (slug: string) => {
    const i = LIFE_PAGES.findIndex((p) => p.slug === slug);
    return i < 0 ? LIFE_PAGES.length : i;
  };
  const sorted = [...subs].sort((a, b) => rank(a.slug) - rank(b.slug));
  return sorted.map((s, i) => {
    const page = LIFE_PAGES[rank(s.slug)];
    const firstCustom = !page && (i === 0 || !!LIFE_PAGES[rank(sorted[i - 1]!.slug)]);
    return { ...s, groupStart: i > 0 && (!!page?.groupStart || firstCustom) };
  });
}

/** Pages that became part of another: a menu entry left over from before still goes to the right place. */
const MOVED: Record<string, string> = { jobs: "/life/career/jobs" };

export const lifePageHref = (slug: string) => MOVED[slug] ?? (LIFE_PAGES.some((p) => p.slug === slug) ? `/life/${slug}` : `/c/life/${slug}`);
