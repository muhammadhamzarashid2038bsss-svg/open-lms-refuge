"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { usePathname } from "next/navigation";
import { useT } from "@/components/i18n/locale-provider";
import { THEME_EVENT, applyTheme, readThemeChoice, writeThemeChoice, type ThemeChoice } from "@/lib/theme";
import { cx } from "./tones";

const CHOICE_KEYS: Record<ThemeChoice, "theme.system" | "theme.light" | "theme.dark"> = {
  system: "theme.system",
  light: "theme.light",
  dark: "theme.dark",
};

/// Sun when the page is light, moon when it is dark. The name says System,
/// Light, or Dark, which is the saved choice rather than only the paint.
export function ThemeToggle({ placement }: { placement: "down" | "up" }) {
  const pathname = usePathname() ?? "";
  const t = useT();
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<ThemeChoice>("system");
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const sync = () => {
      setChoice(readThemeChoice());
      setDark(document.documentElement.classList.contains("dark"));
    };
    sync();
    window.addEventListener(THEME_EVENT, sync);
    return () => window.removeEventListener(THEME_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPointer = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || rootRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [open]);

  const choose = (next: ThemeChoice) => {
    writeThemeChoice(next);
    applyTheme(next, pathname);
    window.dispatchEvent(new Event(THEME_EVENT));
    setOpen(false);
    buttonRef.current?.focus();
  };

  const Icon = dark ? Moon : Sun;
  return (
    <div className="relative shrink-0" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="inline-flex size-11 items-center justify-center rounded-lg text-ink hover:bg-ink/5"
        aria-label={t("theme.current", { choice: t(CHOICE_KEYS[choice]) })}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon aria-hidden="true" className="size-5" />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={t("theme.menu")}
          className={
            placement === "up"
              ? "absolute right-0 bottom-full z-50 mb-1 flex min-w-36 flex-col rounded-lg border border-line bg-card p-1 shadow-sm"
              : "absolute right-0 top-full z-50 mt-1 flex min-w-36 flex-col rounded-lg border border-line bg-card p-1 shadow-sm"
          }
        >
          {(Object.keys(CHOICE_KEYS) as ThemeChoice[]).map((item) => {
            const selected = choice === item;
            return (
              <button
                key={item}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                className={
                  selected
                    ? "flex min-h-11 items-center rounded-md bg-ink/10 px-3 text-left text-base font-medium text-ink"
                    : "flex min-h-11 items-center rounded-md px-3 text-left text-base font-medium text-ink hover:bg-ink/5"
                }
                onClick={() => choose(item)}
              >
                {t(CHOICE_KEYS[item])}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/// The drawer uses a switch instead of the menu. The menu was a card that
/// opened upward and was cut off by the drawer, leaving a white sliver.
export function DrawerThemeSwitch() {
  const pathname = usePathname() ?? "";
  const t = useT();
  const [choice, setChoice] = useState<ThemeChoice>("system");
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const sync = () => {
      setChoice(readThemeChoice());
      setDark(document.documentElement.classList.contains("dark"));
    };
    sync();
    window.addEventListener(THEME_EVENT, sync);
    return () => window.removeEventListener(THEME_EVENT, sync);
  }, []);

  const choose = (next: ThemeChoice) => {
    writeThemeChoice(next);
    applyTheme(next, pathname);
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  const Icon = dark ? Moon : Sun;
  const explicit = choice === "light" || choice === "dark";
  return (
    <div className="flex w-full flex-col">
      <button
        type="button"
        role="switch"
        aria-checked={dark}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg px-4 text-left text-base font-medium text-ink hover:bg-ink/5 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ink"
        onClick={() => choose(dark ? "light" : "dark")}
      >
        <Icon aria-hidden="true" className="size-5 shrink-0" />
        <span className="min-w-0 flex-1">{t("theme.darkMode")}</span>
        <span
          aria-hidden="true"
          className={cx(
            "relative h-6 w-11 shrink-0 rounded-full",
            dark ? "bg-ink" : "bg-line",
          )}
        >
          <span
            className={cx(
              "absolute top-0.5 size-5 rounded-full bg-card shadow-sm",
              dark ? "left-5" : "left-0.5",
            )}
          />
        </span>
      </button>
      {explicit ? (
        <button
          type="button"
          className="self-start px-4 py-1 text-sm font-medium text-muted underline underline-offset-2 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ink"
          onClick={() => choose("system")}
        >
          {t("theme.matchDevice")}
        </button>
      ) : null}
    </div>
  );
}
