/**
 * Life pages: names and order shared by the sidebar, tabs and the backend defaults (back/app/categories/router.py).
 * Three groups, each starting with `groupStart`: what you do day to day, the job search, then the long lists.
 * `role` says what belongs on the page, so goals live in one place (shown under the tabs).
 */
export const LIFE_PAGES: { slug: string; label: string; groupStart?: boolean; role?: string }[] = [
  { slug: "tasks", label: "Tasks", role: "Small things for today and tomorrow. Goals for the year are in Plans." },
  { slug: "plans", label: "Plans", role: "What you want from the year, without dates. When and how is in Roadmaps." },
  { slug: "improvements", label: "Improvements", role: "Habits and traits to keep for good, without yearly numbers. Goals for the year are in Plans." },
  { slug: "roadmaps", label: "Roadmaps", role: "When and how: the one calendar for the year. What you want is in Plans; the job search's details are in Career." },
  { slug: "career", label: "Career", groupStart: true, role: "The job search's details: target, weekly plan, applications. Its milestones and learning are in Roadmaps." },
  { slug: "purchases", label: "Purchases", groupStart: true },
  { slug: "collection", label: "Collecting" },
  { slug: "places", label: "Must visit" },
  { slug: "games", label: "Games" },
];

/**
 * Life's menu in the order above, whatever order the rows were saved in (menus created before the groups keep
 * their old order in the database). A row that isn't one of these pages is left out.
 */
export function lifeNavOrder<T extends { slug: string }>(subs: T[]): (T & { groupStart: boolean })[] {
  const rank = (slug: string) => {
    const i = LIFE_PAGES.findIndex((p) => p.slug === slug);
    return i < 0 ? LIFE_PAGES.length : i;
  };
  const sorted = subs.filter((s) => rank(s.slug) < LIFE_PAGES.length).sort((a, b) => rank(a.slug) - rank(b.slug));
  return sorted.map((s, i) => ({ ...s, groupStart: i > 0 && !!LIFE_PAGES[rank(s.slug)]!.groupStart }));
}

export const lifePageHref = (slug: string) => `/life/${slug}`;
