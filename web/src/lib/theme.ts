/**
 * Theme mode (ui-design.md 3.3, K-10): light, dark, or system; the default follows the system.
 * The `dark` class on <html> drives shadcn/ui tokens; `<CeterisChart>` watches the same class.
 */

export type ThemeMode = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "ceteris-theme";

/** Inline script for <head>: applies the stored mode before paint to avoid a flash. */
export const THEME_INIT_SCRIPT = `(function(){try{var m=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)})||"system";var d=m==="dark"||(m==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light"}catch(e){}})()`;

export function applyTheme(mode: ThemeMode): void {
  const dark =
    mode === "dark" ||
    (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

export function setTheme(mode: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Storage may be unavailable (private mode); the mode still applies for this page.
  }
  applyTheme(mode);
}
