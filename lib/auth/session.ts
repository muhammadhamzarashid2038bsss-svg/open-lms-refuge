// iron-session seals the cookie so the browser cannot edit the session id.
// It is the session library the Next.js 16 cache-components guide uses, and
// it was updated in 2026. The account check itself stays in this app because
// learners sign in with a code and a PIN, and those hashes already live on
// our tables. A hosted login service would send learner codes off the center's
// server, which this project does not do.
//
// The cookie is not the permission. Every page and API loads the session row
// and the account. Logout sets revokedAt, so a copied cookie dies immediately.
import { getIronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { SESSION_ABSOLUTE_MS, SESSION_COOKIE } from "./constants";
import { sessionCookieSecure } from "./session-cookie";
import { assertSessionSecret } from "./session-secret";
import { createSessionRow, findSessionRow, revokeSessionRow, touchSessionRow } from "./session-db";
import { sessionVerdict, shouldDropSessionCookie, shouldTouchSession } from "./session-policy";

type CookieData = {
  sessionId?: string;
};

function sessionOptions(): SessionOptions {
  // After connection() in cookieSession, so this does not run during static
  // generation of a page that never opens a session.
  const password = assertSessionSecret(process.env.SESSION_SECRET);
  return {
    cookieName: SESSION_COOKIE,
    password,
    ttl: SESSION_ABSOLUTE_MS / 1000,
    cookieOptions: {
      httpOnly: true,
      // Defaults to true. SESSION_COOKIE_SECURE=false is for a production
      // build served over plain HTTP on a local network.
      secure: sessionCookieSecure(),
      sameSite: "lax",
      path: "/",
    },
  };
}

async function cookieSession() {
  // iron-session reads the clock while opening the cookie. Cache Components
  // refuses to prerender that. connection() waits for a real request first,
  // which is what a sign-in check needs on a shared phone anyway.
  await connection();
  return getIronSession<CookieData>(await cookies(), sessionOptions());
}

export async function openSession(userId: string, now = new Date()): Promise<void> {
  const row = await createSessionRow(userId, now);
  const session = await cookieSession();
  session.sessionId = row.id;
  await session.save();
}

export async function revokeCurrentSession(now = new Date()): Promise<void> {
  const session = await cookieSession();
  if (session.sessionId) await revokeSessionRow(session.sessionId, now);
  session.destroy();
}

export type SessionClock = {
  authSessionId: string;
  serverNow: string;
  lastSeenAt: string;
  expiresAt: string;
};

/// Facts from a sign-in the server has already allowed. The phone keeps these
/// so a later save can see that the class was opened while signed in. This
/// does not include the cookie, the PIN, or the sealed secret, and it does
/// not change or revoke the session.
export async function readSessionClock(): Promise<SessionClock | null> {
  let sessionId: string | undefined;
  try {
    const session = await cookieSession();
    sessionId = session.sessionId;
  } catch {
    return null;
  }
  if (!sessionId) return null;
  const row = await findSessionRow(sessionId);
  if (!row) return null;
  const serverNow = new Date();
  if (sessionVerdict(row, serverNow) !== "ok") return null;
  return {
    authSessionId: row.id,
    serverNow: serverNow.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  };
}

export async function readSessionUserId(now?: Date): Promise<string | null> {
  let sessionId: string | undefined;
  try {
    // Read the cookie before the clock. With Cache Components, new Date() in a
    // default argument runs before this await and Next.js refuses to prerender it.
    const session = await cookieSession();
    sessionId = session.sessionId;
  } catch {
    return null;
  }
  if (!sessionId) return null;

  const checkedAt = now ?? new Date();
  const row = await findSessionRow(sessionId);
  if (!row) return null;
  const verdict = sessionVerdict(row, checkedAt);
  // A page is not allowed to change cookies. The dead cookie is removed by
  // /session/clear, which is the only place that may write it.
  if (shouldDropSessionCookie(verdict)) {
    if (!row.revokedAt) await revokeSessionRow(row.id, checkedAt);
    return null;
  }
  if (shouldTouchSession(row, checkedAt)) await touchSessionRow(row.id, checkedAt);
  return row.userId;
}
