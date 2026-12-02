// @vitest-environment happy-dom

import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkToDoCard } from "@/components/work-to-do";
import type { WorkSource } from "@/lib/lms/work-to-do";

vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

const nowIso = "2026-12-02T08:00:00.000Z";

const items: WorkSource[] = [
  {
    id: "map",
    title: "Map sketch",
    sectionName: "Afternoon Group",
    courseTitle: "English",
    dueAt: "2026-11-28T16:00:00.000Z",
    submitted: false,
  },
  {
    id: "story",
    title: "Read the short story",
    sectionName: "Morning Group",
    courseTitle: "English",
    dueAt: "2026-12-02T16:00:00.000Z",
    submitted: false,
  },
  {
    id: "tables",
    title: "Times table sheet",
    sectionName: "Morning Group",
    courseTitle: "Number sense",
    dueAt: "2026-12-03T16:00:00.000Z",
    submitted: false,
  },
  {
    id: "photo",
    title: "Photo of the exercise",
    sectionName: "Morning Group",
    courseTitle: "Number sense",
    dueAt: "2026-12-04T16:00:00.000Z",
    submitted: false,
  },
  {
    id: "notes",
    title: "Listening notes",
    sectionName: "Afternoon Group",
    courseTitle: "English",
    dueAt: null,
    submitted: false,
  },
  {
    id: "sent",
    title: "Already sent practice",
    sectionName: "Morning Group",
    courseTitle: "English",
    dueAt: "2026-12-01T16:00:00.000Z",
    submitted: true,
  },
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

describe("work to do card", () => {
  it("shows four rows, the total, and the three badges", () => {
    act(() => {
      root.render(
        <WorkToDoCard items={items} timeZone="UTC" nowIso={nowIso} waitingAssignmentIds={["photo"]} seeAllHref="/student/homework" />,
      );
    });
    const rows = [...container.querySelectorAll("[data-work-row]")];
    expect(rows).toHaveLength(4);
    expect(rows.map((row) => row.getAttribute("data-work-status"))).toEqual(["overdue", "todo", "todo", "waiting"]);
    expect(container.textContent).toContain("Overdue");
    expect(container.textContent).toContain("To do");
    expect(container.textContent).toContain("Saved on this phone, waiting to send");
    expect(container.textContent).toContain("Fri 4 Dec");
    expect(container.textContent).not.toContain("Listening notes");
    expect(container.textContent).not.toContain("Already sent practice");
    expect(container.querySelector("a")?.textContent).toBe("See all (5)");
    expect(container.querySelector("a")?.getAttribute("href")).toBe("/student/homework");
  });

  it("shows an empty line when nothing is waiting", () => {
    act(() => {
      root.render(<WorkToDoCard items={[]} timeZone="UTC" nowIso={nowIso} waitingAssignmentIds={[]} />);
    });
    expect(container.textContent).toContain("Nothing to do right now");
    expect(container.querySelector("svg")).toBeTruthy();
    expect(container.querySelector("a")).toBeNull();
  });
});
