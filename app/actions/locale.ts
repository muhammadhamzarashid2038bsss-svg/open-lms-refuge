"use server";

import { cookies } from "next/headers";
import { isLocale, LOCALE_COOKIE, localeCookieOptions } from "@/lib/i18n/locale";

/// Stores the display language. It does not touch the session, the account, or any academic row.
export async function setLocaleAction(locale: string): Promise<{ ok: boolean }> {
  if (!isLocale(locale)) return { ok: false };
  const jar = await cookies();
  jar.set(LOCALE_COOKIE, locale, localeCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true };
}
