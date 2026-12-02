import { describe, expect, it } from "vitest";
import { THEME_STORAGE_KEY, isPrintPath, themeBootScript, themeChoice } from "@/lib/theme";

describe("theme choice", () => {
  it("keeps system, light, and dark, and treats anything else as system", () => {
    expect(themeChoice("system")).toBe("system");
    expect(themeChoice("light")).toBe("light");
    expect(themeChoice("dark")).toBe("dark");
    expect(themeChoice(null)).toBe("system");
    expect(themeChoice("blue")).toBe("system");
  });

  it("keeps the handoff print view on the light path", () => {
    expect(isPrintPath("/handoff/report-1/print")).toBe(true);
    expect(isPrintPath("/handoff/report-1/print/")).toBe(true);
    expect(isPrintPath("/handoff/report-1")).toBe(false);
    expect(isPrintPath("/handoff/report-1/print/extra")).toBe(false);
  });

  it("boots from storage before paint and survives a blocked store", () => {
    expect(themeBootScript).toContain("try");
    expect(themeBootScript).toContain("catch");
    expect(themeBootScript).toContain(THEME_STORAGE_KEY);
    expect(themeBootScript).toContain("prefers-color-scheme: dark");
    expect(themeBootScript).toContain("themeLock");
  });
});
