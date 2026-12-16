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

/// Same cookie and server action as the staff language control. The look
/// belongs to the family header only.
export function ParentLanguageSwitch() {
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
        .then(() => router.refresh());
    });
  }

  return (
    <div role="group" aria-label={t("common.language")} className="family-languages">
      {LOCALES.map((item) => (
        <button key={item} type="button" aria-pressed={item === locale} onClick={() => choose(item)}>
          {NAMES[item]}
        </button>
      ))}
    </div>
  );
}
