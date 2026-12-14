import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sessionCookieSecure } from "../lib/auth/session-cookie";

describe("session cookie secure flag", () => {
  it("stays secure when the env var is missing or blank", () => {
    expect(sessionCookieSecure(undefined)).toBe(true);
    expect(sessionCookieSecure("")).toBe(true);
    expect(sessionCookieSecure("   ")).toBe(true);
  });

  it("accepts true and false, ignoring case and surrounding spaces", () => {
    expect(sessionCookieSecure("true")).toBe(true);
    expect(sessionCookieSecure("TRUE")).toBe(true);
    expect(sessionCookieSecure("1")).toBe(true);
    expect(sessionCookieSecure("false")).toBe(false);
    expect(sessionCookieSecure(" False ")).toBe(false);
    expect(sessionCookieSecure("0")).toBe(false);
  });

  it("rejects any other value instead of guessing", () => {
    expect(() => sessionCookieSecure("no")).toThrow(/SESSION_COOKIE_SECURE/);
    expect(() => sessionCookieSecure("yes")).toThrow(/true or false/);
  });

  it("is the flag both cookie writers use", () => {
    const root = process.cwd();
    const session = readFileSync(join(root, "lib/auth/session.ts"), "utf8");
    const clear = readFileSync(join(root, "app/session/clear/route.ts"), "utf8");
    expect(session).toContain("sessionCookieSecure()");
    expect(clear).toContain("sessionCookieSecure()");
    expect(session).not.toContain('secure: process.env.NODE_ENV === "production"');
    expect(clear).not.toContain('secure: process.env.NODE_ENV === "production"');
  });
});
