// Browsers store a Secure cookie only on HTTPS. A production build sets
// NODE_ENV to production, so the old rule (secure whenever NODE_ENV is
// production) drops the sign-in cookie on a local network that has no
// certificate. SESSION_COOKIE_SECURE defaults to true so a public site stays
// HTTPS-only. Set it to false only for that plain-HTTP network.

const TRUE_VALUES = new Set(["true", "1"]);
const FALSE_VALUES = new Set(["false", "0"]);

export function sessionCookieSecure(raw = process.env.SESSION_COOKIE_SECURE): boolean {
  if (raw === undefined || raw.trim() === "") return true;
  const value = raw.trim().toLowerCase();
  if (TRUE_VALUES.has(value)) return true;
  if (FALSE_VALUES.has(value)) return false;
  throw new Error(
    "SESSION_COOKIE_SECURE must be true or false. Leave it unset to keep the sign-in cookie HTTPS-only.",
  );
}
