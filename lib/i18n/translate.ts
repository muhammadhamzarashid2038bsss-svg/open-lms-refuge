import { en, type MessageKey } from "./messages-en";
import { my } from "./messages-my";
import type { Locale } from "./locale";

export type MessageVars = Record<string, string | number>;

export function formatMessage(template: string, vars?: MessageVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (full, name: string) => {
    const value = vars[name];
    return value === undefined ? full : String(value);
  });
}

/// Blank Myanmar text is treated as missing so the screen never shows an empty label.
export function templateFor(
  locale: Locale,
  key: MessageKey,
  myanmar: Partial<Record<MessageKey, string>> = my,
): string {
  if (locale === "my") {
    const value = myanmar[key];
    if (value && value.trim()) return value;
  }
  return en[key];
}

export function translate(locale: Locale, key: MessageKey, vars?: MessageVars): string {
  return formatMessage(templateFor(locale, key, my), vars);
}

export function missingMyanmarKeys(): MessageKey[] {
  return (Object.keys(en) as MessageKey[]).filter((key) => !my[key]?.trim());
}

export type Translator = (key: MessageKey, vars?: MessageVars) => string;

export function translatorFor(locale: Locale): Translator {
  return (key, vars) => translate(locale, key, vars);
}
