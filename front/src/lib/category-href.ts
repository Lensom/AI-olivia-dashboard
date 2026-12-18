/** The built-in sections' routes (back/app/categories/router.py creates exactly these). */
const ROUTES: Record<string, string> = {
  investing: "/investing",
  cinematography: "/cinematography",
  library: "/library",
  life: "/life",
};

export const categoryHref = (slug: string) => ROUTES[slug] ?? "/";
