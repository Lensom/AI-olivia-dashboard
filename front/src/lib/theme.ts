/*
 * Light, dark or as the system says. The choice is kept on this device (localStorage) and applied as .dark on <html>
 * (the dark variables are in globals.css). THEME_SCRIPT runs in <head> before the page paints, so a dark page never
 * flashes light first.
 */

export type ThemeChoice = "system" | "light" | "dark";
export const THEME_KEY = "olivia.theme";

/** Whether the page is dark for a stored choice (anything unknown means "system") and the system's setting. */
export function isDark(stored: string | null, systemDark: boolean): boolean {
  return stored === "dark" || (stored !== "light" && systemDark);
}

export function storedTheme(): ThemeChoice {
  const v = typeof window === "undefined" ? null : window.localStorage.getItem(THEME_KEY);
  return v === "light" || v === "dark" ? v : "system";
}

const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;

export function applyTheme(choice: ThemeChoice = storedTheme()) {
  document.documentElement.classList.toggle("dark", isDark(choice, systemDark()));
}

export function setTheme(choice: ThemeChoice) {
  if (choice === "system") window.localStorage.removeItem(THEME_KEY);
  else window.localStorage.setItem(THEME_KEY, choice);
  applyTheme(choice);
}

/** Follows the system while the choice is "system" (it turns dark at sunset on a phone). */
export function watchSystemTheme(): () => void {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const on = () => storedTheme() === "system" && applyTheme("system");
  mq.addEventListener("change", on);
  return () => mq.removeEventListener("change", on);
}

/** Inline in <head>: the same rule as isDark, before React loads. */
export const THEME_SCRIPT = `try{var s=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(s==="dark"||(s!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;
