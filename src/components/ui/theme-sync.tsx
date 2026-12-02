"use client";

import { useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import { THEME_EVENT, applyTheme, readThemeChoice } from "@/lib/theme";

/// Puts the saved choice back on the document after navigation. The inline
/// script already did this before paint. This covers a later page change,
/// including the print view, which always stays light.
export function ThemeSync() {
  const pathname = usePathname() ?? "";
  useLayoutEffect(() => {
    const apply = () => {
      applyTheme(readThemeChoice(), pathname);
      window.dispatchEvent(new Event(THEME_EVENT));
    };
    apply();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystem = () => {
      if (readThemeChoice() !== "system") return;
      apply();
    };
    media.addEventListener("change", onSystem);
    const onBeforePrint = () => {
      document.documentElement.classList.remove("dark");
      document.documentElement.dataset.themeLock = "light";
      document.documentElement.style.colorScheme = "light";
    };
    const onAfterPrint = () => apply();
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      media.removeEventListener("change", onSystem);
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
    };
  }, [pathname]);
  return null;
}
