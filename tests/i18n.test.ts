import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/messages-en";
import { isLocale, localeCookieHeader, parseLocale, LOCALE_COOKIE } from "@/lib/i18n/locale";
import { missingMyanmarKeys, templateFor, translate } from "@/lib/i18n/translate";
import { navMessageKey } from "@/lib/i18n/nav";

describe("locale allowlist", () => {
  it("defaults to English", () => {
    expect(parseLocale(undefined)).toBe("en");
    expect(parseLocale("")).toBe("en");
    expect(parseLocale("en")).toBe("en");
  });

  it("accepts Myanmar", () => {
    expect(parseLocale("my")).toBe("my");
    expect(isLocale("my")).toBe(true);
  });

  it("rejects an invalid cookie value", () => {
    expect(parseLocale("fr")).toBe("en");
    expect(parseLocale("my; path=/")).toBe("en");
    expect(isLocale("english")).toBe(false);
  });
});

describe("translation catalogue", () => {
  it("keeps every Myanmar string filled", () => {
    expect(missingMyanmarKeys()).toEqual([]);
  });

  it("falls back to English when a Myanmar string is missing", () => {
    expect(templateFor("my", "common.signIn", {})).toBe(en["common.signIn"]);
    expect(templateFor("my", "common.signIn", { "common.signIn": "   " })).toBe(en["common.signIn"]);
  });

  it("uses the Myanmar text and fills placeholders", () => {
    expect(translate("en", "common.signIn")).toBe("Sign in");
    expect(translate("my", "common.signIn")).toBe("ဝင်မည်");
    expect(translate("my", "common.hello", { name: "Ada" })).toBe("မင်္ဂလာပါ၊ Ada");
    expect(translate("en", "attendance.status.PRESENT")).toBe("Present");
    expect(translate("my", "attendance.status.PRESENT")).toBe("တက်ရောက်");
  });

  it("maps navigation without changing the stored route ids", () => {
    expect(navMessageKey("TEACHER", "attendance")).toBe("nav.teacher.attendance");
    expect(navMessageKey("CENTER_DIRECTOR", "sections")).toBe("nav.director.sections");
    expect(navMessageKey("ADMIN", "audit")).toBe("nav.admin.audit");
    expect(navMessageKey("STUDENT", "missing")).toBeNull();
  });

  it("writes only an allowlisted cookie", () => {
    const header = localeCookieHeader("my", false);
    expect(header.startsWith(`${LOCALE_COOKIE}=my;`)).toBe(true);
    expect(header).toContain("SameSite=Lax");
    expect(header).not.toContain("Secure");
    expect(localeCookieHeader("en", true)).toContain("Secure");
  });
});
