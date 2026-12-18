import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sessionCookieSecure } from "../lib/auth/session-cookie";

const ENV_KEY = "SESSION_COOKIE_SECURE";

// A developer's .env may set this to false for a Wi-Fi test. These tests put
// the value back so the next file still sees that local choice.
let previous: string | undefined;

beforeEach(() => {
  previous = process.env[ENV_KEY];
});

afterEach(() => {
  if (previous === undefined) delete process.env[ENV_KEY];
  else process.env[ENV_KEY] = previous;
});

describe("session cookie secure flag", () => {
  it("stays secure when the env var is missing or blank", () => {
    delete process.env[ENV_KEY];
    expect(sessionCookieSecure()).toBe(true);
    process.env[ENV_KEY] = "";
    expect(sessionCookieSecure()).toBe(true);
    process.env[ENV_KEY] = "   ";
    expect(sessionCookieSecure()).toBe(true);
  });

  it("respects an explicit false for a plain-HTTP local network", () => {
    process.env[ENV_KEY] = "false";
    expect(sessionCookieSecure()).toBe(false);
  });

  it("respects an explicit true", () => {
    process.env[ENV_KEY] = "true";
    expect(sessionCookieSecure()).toBe(true);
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
