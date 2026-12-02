// The choice lives on the phone, not on the account. A shared phone can be
// handed over, and the theme must still work when the network is down.
export const THEME_STORAGE_KEY = "lms-theme";

export const THEME_EVENT = "lms-theme";

export type ThemeChoice = "system" | "light" | "dark";

const PRINT_PATH = /^\/handoff\/[^/]+\/print\/?$/;

export function isPrintPath(pathname: string): boolean {
  return PRINT_PATH.test(pathname);
}

export function themeChoice(value: string | null): ThemeChoice {
  if (value === "light" || value === "dark" || value === "system") return value;
  return "system";
}

export function readThemeChoice(): ThemeChoice {
  try {
    return themeChoice(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    // A locked-down browser can refuse storage. System is the fallback.
    return "system";
  }
}

export function writeThemeChoice(choice: ThemeChoice): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // The choice still applies until this page is closed.
  }
}

export function prefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/// A printed handoff stays light so a centre does not spend ink on a dark page.
export function themeIsDark(choice: ThemeChoice, pathname: string): boolean {
  if (isPrintPath(pathname)) return false;
  if (choice === "dark") return true;
  if (choice === "light") return false;
  return prefersDark();
}

export function applyTheme(choice: ThemeChoice, pathname: string): boolean {
  const dark = themeIsDark(choice, pathname);
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.dataset.theme = choice;
  if (isPrintPath(pathname)) root.dataset.themeLock = "light";
  else delete root.dataset.themeLock;
  root.style.colorScheme = dark ? "dark" : "light";
  return dark;
}

// Runs from the root document before the first paint. It repeats the rules
// above because the page cannot import this module until after that paint.
export const themeBootScript = `(function(){try{var stored=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});var choice=stored==="light"||stored==="dark"||stored==="system"?stored:"system";var print=${PRINT_PATH.toString()}.test(location.pathname);var dark=!print&&(choice==="dark"||(choice==="system"&&matchMedia("(prefers-color-scheme: dark)").matches));var root=document.documentElement;root.classList.toggle("dark",dark);root.dataset.theme=choice;if(print)root.dataset.themeLock="light";else delete root.dataset.themeLock;root.style.colorScheme=dark?"dark":"light";}catch(e){}})();`;
