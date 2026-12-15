// @vitest-environment happy-dom

import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageSelector } from "@/components/i18n/language-selector";
import { LocaleProvider, useT } from "@/components/i18n/locale-provider";
import { parseLocale } from "@/lib/i18n/locale";
import { AppShell } from "@/src/components/ui/app-shell";
import { GuestFrame } from "@/src/components/ui/guest-frame";
import { LearnerSignInForm } from "@/components/learner-sign-in";
import { StaffSignInForm } from "@/components/staff-sign-in";
import type { RoleName } from "@/lib/auth/permissions";

const refresh = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  usePathname: () => "/teacher",
  useRouter: () => ({ refresh }),
}));

vi.mock("@/app/actions/locale", () => ({
  setLocaleAction: vi.fn(async () => ({ ok: true })),
}));

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  refresh.mockClear();
  document.cookie = "lms-locale=; Path=/; Max-Age=0";
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function Probe() {
  const t = useT();
  return <p data-probe="">{t("common.signIn")}</p>;
}

function render(node: ReactNode) {
  act(() => {
    root.render(node);
  });
}

describe("language selector", () => {
  it("shows English and Myanmar on the staff sign-in card", () => {
    render(
      <LocaleProvider locale="en">
        <GuestFrame title="Staff sign-in">
          <StaffSignInForm />
        </GuestFrame>
      </LocaleProvider>,
    );
    const selector = container.querySelector("[data-language-selector]");
    expect(selector?.textContent).toContain("English");
    expect(selector?.textContent).toContain("မြန်မာ");
    expect(container.textContent).toContain("Sign in");
  });

  it("shows the selector on the learner sign-in card", () => {
    render(
      <LocaleProvider locale="en">
        <GuestFrame title="Learner sign-in">
          <LearnerSignInForm />
        </GuestFrame>
      </LocaleProvider>,
    );
    const selector = container.querySelector("[data-language-selector]");
    expect(selector?.textContent).toContain("English");
    expect(selector?.textContent).toContain("မြန်မာ");
  });

  it("switches the interface to Myanmar and keeps an unsaved field", () => {
    let submitted = 0;
    render(
      <LocaleProvider locale="en">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submitted += 1;
          }}
        >
          <input aria-label="Email" defaultValue="ada@example.test" />
          <Probe />
          <LanguageSelector />
          <button type="submit">Save</button>
        </form>
      </LocaleProvider>,
    );
    const myanmar = [...container.querySelectorAll("button")].find((button) => button.textContent === "မြန်မာ");
    act(() => {
      myanmar?.click();
    });
    expect(submitted).toBe(0);
    expect(container.querySelector("input")?.value).toBe("ada@example.test");
    expect(container.querySelector("[data-probe]")?.textContent).toBe("ဝင်မည်");
    expect(document.documentElement.lang).toBe("my");
    expect(document.cookie).toContain("lms-locale=my");

    // A refresh reads the cookie again and passes that locale into the page.
    act(() => root.unmount());
    root = createRoot(container);
    const saved = document.cookie.split("; ").find((part) => part.startsWith("lms-locale="))?.split("=")[1];
    render(
      <LocaleProvider locale={parseLocale(saved)}>
        <Probe />
      </LocaleProvider>,
    );
    expect(container.querySelector("[data-probe]")?.textContent).toBe("ဝင်မည်");
    expect(document.documentElement.lang).toBe("my");
  });

  it("shows the selector and translated navigation for every role", () => {
    const roles: RoleName[] = ["STUDENT", "TEACHER", "CENTER_DIRECTOR", "ADMIN"];
    for (const role of roles) {
      render(
        <LocaleProvider locale="my">
          <AppShell role={role} userName="Ada" signOut={<button type="button">ထွက်မည်</button>}>
            <h1>Ada</h1>
          </AppShell>
        </LocaleProvider>,
      );
      expect(container.querySelectorAll("[data-language-selector]").length).toBeGreaterThan(0);
      expect(container.textContent).toContain("ပင်မ");
    }
    act(() => root.unmount());
    root = createRoot(container);
    render(
      <LocaleProvider locale="en">
        <AppShell role="TEACHER" userName="Ada" signOut={<button type="button">Sign out</button>}>
          <h1>Ada</h1>
        </AppShell>
      </LocaleProvider>,
    );
    expect(container.textContent).toContain("Attendance");
    expect(container.textContent).toContain("Sign out");
  });
});

function useAttendanceProbe(): string {
  const t = useT();
  return t("attendance.status.ABSENT");
}

function AttendanceProbe() {
  return <p data-attendance="">{useAttendanceProbe()}</p>;
}

describe("Myanmar text", () => {
  it("renders a Myanmar attendance status", () => {
    render(
      <LocaleProvider locale="my">
        <AttendanceProbe />
      </LocaleProvider>,
    );
    expect(container.querySelector("[data-attendance]")?.textContent).toBe("ပျက်ကွက်");
    expect(container.textContent).toMatch(/[\u1000-\u109F]/);
  });
});
