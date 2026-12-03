// @vitest-environment happy-dom

import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WeekBoard } from "@/components/week-board";
import { visibleWeekdays, type WeekBoardSession } from "@/lib/lms/week-board";

vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

const sessions: WeekBoardSession[] = [
  { id: "mon", courseKey: "english", courseName: "English", startTime: "09:00", weekday: "MONDAY", detail: "Morning Group" },
  { id: "wed", courseKey: "english", courseName: "English", startTime: "11:00", weekday: "WEDNESDAY", detail: "Morning Group" },
  { id: "fri", courseKey: "numbers", courseName: "Number sense", startTime: "14:00", weekday: "FRIDAY", detail: "Afternoon Group" },
  { id: "sat", courseKey: "english", courseName: "English", startTime: "10:00", weekday: "SATURDAY", detail: "Morning Group" },
];

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function renderBoard() {
  act(() => {
    root.render(
      <WeekBoard
        sessions={sessions}
        weekOf="2026-11-30"
        timeZone="UTC"
        previousHref="/student?week=2026-11-23"
        nextHref="/student?week=2026-12-07"
        nowIso="2026-12-02T08:00:00.000Z"
      />,
    );
  });
}

describe("week board", () => {
  it("keeps Saturday only when a class is booked, and always keeps Monday to Friday", () => {
    expect(visibleWeekdays(sessions)).toEqual(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"]);
    expect(visibleWeekdays(sessions.filter((session) => session.weekday !== "SATURDAY"))).not.toContain("SATURDAY");
  });

  it("highlights today, hides Sunday, and lists one day under the phone chips", () => {
    renderBoard();
    expect(container.textContent).toContain("Week of 30 Nov 2026 to 6 Dec 2026");
    expect(container.querySelector("[data-week-column='SATURDAY']")).toBeTruthy();
    expect(container.querySelector("[data-week-column='SUNDAY']")).toBeNull();
    expect(container.querySelector("[data-week-column='WEDNESDAY']")?.textContent).toContain("Today");
    expect(container.querySelector("[data-week-column='WEDNESDAY']")?.getAttribute("aria-current")).toBe("date");
    expect(container.querySelector("[data-week-column='TUESDAY']")?.textContent).toContain("–");
    expect(container.querySelector("[data-week-layout='days']")?.className).not.toContain("overflow-x");
    expect(container.querySelector("[data-week-layout='columns']")?.className).not.toContain("overflow-x");

    const english = container.querySelector("[data-course-key='english']");
    const numbers = container.querySelector("[data-course-key='numbers']");
    expect(english?.querySelector("[data-course-bar]")?.className).toContain("bg-sky-accent");
    expect(numbers?.querySelector("[data-course-bar]")?.className).toContain("bg-lavender-accent");
    expect(container.textContent).toContain("Morning Group");

    const list = container.querySelector("[data-week-day-list]");
    expect(list?.textContent).toContain("11:00");
    expect(list?.textContent).not.toContain("14:00");

    const friday = container.querySelector("[data-week-layout='days'] button[data-week-day='FRIDAY']") as HTMLButtonElement;
    act(() => {
      friday.click();
    });
    expect(container.querySelector("[data-week-day-list]")?.textContent).toContain("Number sense");
    expect(container.querySelector("[data-week-day-list]")?.textContent).toContain("14:00");
    expect(container.querySelector("[data-week-day-list]")?.textContent).not.toContain("11:00");

    const links = [...container.querySelectorAll("a")].map((link) => link.getAttribute("href"));
    expect(links).toContain("/student?week=2026-11-23");
    expect(links).toContain("/student?week=2026-12-07");
  });
});
