"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { parseLocale, type Locale } from "@/lib/i18n/locale";
import { translate, type MessageVars, type Translator } from "@/lib/i18n/translate";
import type { MessageKey } from "@/lib/i18n/messages-en";

type LocaleState = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
};

const LocaleContext = createContext<LocaleState>({
  locale: "en",
  setLocale: () => undefined,
});

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const safe = parseLocale(locale);
  const [current, setCurrent] = useState<Locale>(safe);
  // The server passes the cookie locale in. Follow it when that value changes
  // (after a refresh) without resetting the choice the person just made, and
  // without remounting the page — remounting would drop unsaved form text.
  const [fromServer, setFromServer] = useState<Locale>(safe);
  if (safe !== fromServer) {
    setFromServer(safe);
    setCurrent(safe);
  }

  useEffect(() => {
    document.documentElement.lang = current;
  }, [current]);

  const value = useMemo<LocaleState>(() => ({ locale: current, setLocale: setCurrent }), [current]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext).locale;
}

export function useSetLocale(): (locale: Locale) => void {
  return useContext(LocaleContext).setLocale;
}

export function useT(): Translator {
  const locale = useLocale();
  return (key: MessageKey, vars?: MessageVars) => translate(locale, key, vars);
}
