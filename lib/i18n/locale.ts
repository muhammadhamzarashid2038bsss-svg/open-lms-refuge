// Display language only. It is not an account setting, so a shared phone can
// switch language without another sign-in and without writing the database.
// A cookie is used instead of localStorage so the server can render the same
// language as the phone before the page becomes interactive.

export const LOCALE_COOKIE = "lms-locale";

export const LOCALE_MAX_AGE = 60 * 60 * 24 * 365;

export const LOCALES = ["en", "my"] as const;

export type Locale = (typeof LOCALES)[number];

export function isLocale(value: string | null | undefined): value is Locale {
  return value === "en" || value === "my";
}

/// Unknown or empty values stay English. The cookie is never trusted as a
/// permission, an identity, or a stored academic value.
export function parseLocale(value: string | null | undefined): Locale {
  return isLocale(value) ? value : "en";
}

export function localeCookieOptions(secure: boolean) {
  return {
    path: "/",
    maxAge: LOCALE_MAX_AGE,
    sameSite: "lax" as const,
    // Not httpOnly: the phone must be able to remember the choice when the
    // network is down. The server still ignores any value outside the allowlist.
    httpOnly: false,
    secure,
  };
}

export function localeCookieHeader(locale: Locale, secure: boolean): string {
  const suffix = secure ? "; Secure" : "";
  return `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${LOCALE_MAX_AGE}; SameSite=Lax${suffix}`;
}

// Runs before the first paint. The root layout cannot read this cookie while
// the static shell is built, and the cookie is not httpOnly so the phone can
// set the document language itself. Only the two allowlisted values are used.
export const localeBootScript = `(function(){try{var m=document.cookie.match(/(?:^|; )${LOCALE_COOKIE}=([^;]*)/);var v=m?decodeURIComponent(m[1]):"";if(v==="en"||v==="my")document.documentElement.lang=v;}catch(e){}})();`;
