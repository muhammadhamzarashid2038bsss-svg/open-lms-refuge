// @vitest-environment happy-dom

import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NO_ASSIGNED_SUBJECTS, TeacherSectionList } from "@/components/teacher-section-list";

vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

const morning = {
  id: "offering-english",
  sectionId: "section-morning",
  label: "Demo English and Number Sense — Morning Group",
  courseTitle: "Demo English and Number Sense",
  sectionName: "Morning Group",
};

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

function renderList(mode: "sections" | "attendance" | "gradebook", offerings = [morning]) {
  act(() => {
    root.render(<TeacherSectionList offerings={offerings} mode={mode} />);
  });
}

describe("teacher subject destinations", () => {
  it("shows one subject and its teaching tools", () => {
    renderList("sections");
    expect(container.textContent).toContain("Demo English and Number Sense — Morning Group");
    expect(container.textContent).toContain("Morning Group");
    expect(container.querySelector("a[href='/teacher/offerings/offering-english']")?.textContent).toBe("Open subject");
    expect(container.querySelector("a[href='/sections/section-morning/timetable?offeringId=offering-english']")?.textContent).toBe(
      "Timetable",
    );
    expect(container.querySelector("a[href='/teacher/offerings/offering-english/gradebook']")?.textContent).toBe("Gradebook");
    expect(container.querySelector("a[href='/teacher/offerings/offering-english/performance']")?.textContent).toBe(
      "Performance",
    );
  });

  it("links attendance to that subject's timetable", () => {
    renderList("attendance");
    const links = [...container.querySelectorAll("a")].map((link) => [link.textContent, link.getAttribute("href")]);
    expect(links).toEqual([["Take attendance", "/sections/section-morning/timetable?offeringId=offering-english"]]);
  });

  it("links a gradebook card to that subject's gradebook", () => {
    renderList("gradebook");
    const links = [...container.querySelectorAll("a")].map((link) => [link.textContent, link.getAttribute("href")]);
    expect(links).toEqual([["Open gradebook", "/teacher/offerings/offering-english/gradebook"]]);
  });

  it("tells a teacher with no subjects, and shows no actions", () => {
    renderList("attendance", []);
    expect(container.textContent).toContain(NO_ASSIGNED_SUBJECTS);
    expect(container.querySelectorAll("a")).toHaveLength(0);
  });
});
