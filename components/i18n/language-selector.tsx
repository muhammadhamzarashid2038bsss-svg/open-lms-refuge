"use client";

import { startTransition } from "react";
import { useRouter } from "next/navigation";
import { setLocaleAction } from "@/app/actions/locale";
import { useLocale, useSetLocale, useT } from "@/components/i18n/locale-provider";
import { localeCookieHeader, LOCALES, type Locale } from "@/lib/i18n/locale";

const NAMES: Record<Locale, string> = {
  en: "English",
  my: "မြန်မာ",
};

function writeLocaleCookie(locale: Locale) {
  const secure = window.location.protocol === "https:";
  document.cookie = localeCookieHeader(locale, secure);
}

/// A button group, not a form. Changing language must not submit the page
/// the teacher is filling in, and it must not clear what they have typed.
export function LanguageSelector({ placement = "bar" }: { placement?: "bar" | "drawer" }) {
  const t = useT();
  const locale = useLocale();
  const setLocale = useSetLocale();
  const router = useRouter();

  function choose(next: Locale) {
    if (next === locale) return;
    writeLocaleCookie(next);
    setLocale(next);
    startTransition(() => {
      void setLocaleAction(next)
        .catch(() => undefined)
        .then(() => {
          router.refresh();
        });
    });
  }

  return (
    <div
      role="group"
      aria-label={t("common.language")}
      data-language-selector=""
      className={
        placement === "drawer"
          ? "flex w-full min-w-0 flex-wrap items-center gap-1 px-4"
          : "flex shrink-0 items-center gap-1"
      }
    >
      {LOCALES.map((item, index) => {
        const selected = item === locale;
        return (
          <span key={item} className="inline-flex items-center gap-1">
            {index > 0 ? (
              <span aria-hidden="true" className="text-muted">
                |
              </span>
            ) : null}
            <button
              type="button"
              aria-pressed={selected}
              className={
                selected
                  ? "inline-flex h-11 items-center whitespace-nowrap rounded-lg bg-ink/10 px-2 text-base font-medium leading-normal text-ink"
                  : "inline-flex h-11 items-center whitespace-nowrap rounded-lg px-2 text-base font-medium leading-normal text-muted hover:bg-ink/5 hover:text-ink"
              }
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                choose(item);
              }}
            >
              {NAMES[item]}
            </button>
          </span>
        );
      })}
    </div>
  );
}
