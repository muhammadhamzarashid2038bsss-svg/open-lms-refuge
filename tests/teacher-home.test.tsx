// @vitest-environment happy-dom

import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeacherHome } from "@/components/teacher-home";

vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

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

function renderHome() {
  act(() => {
    root.render(
      <TeacherHome
        pin={<h2>Set a new learner PIN</h2>}
        phone={<section id="this-phone">This phone</section>}
      />,
    );
  });
}

describe("teacher home", () => {
  it("keeps the PIN form, then this phone, and does not repeat the work cards", () => {
    renderHome();
    expect(container.textContent).not.toContain("Your work");
    expect(container.textContent).not.toContain("Review conflicts");
    expect(container.textContent).not.toContain("A save stays on this phone first.");
    const hrefs = [...container.querySelectorAll("a")].map((link) => link.getAttribute("href"));
    expect(hrefs).not.toContain("/teacher/records");
    expect(hrefs).not.toContain("/teacher/conflicts");
    expect(hrefs).not.toContain("/handoff");

    const text = container.textContent ?? "";
    const pin = text.indexOf("Set a new learner PIN");
    const phone = text.indexOf("This phone");
    expect(pin).toBeGreaterThanOrEqual(0);
    expect(pin).toBeLessThan(phone);
    expect(container.querySelector("#this-phone")).toBeTruthy();
    expect(container.querySelector("section.bg-zinc-50")?.textContent).toContain("Set a new learner PIN");
  });

  it("does not repeat the menu jobs or invent a count", () => {
    renderHome();
    const hrefs = [...container.querySelectorAll("a")].map((link) => link.getAttribute("href"));
    expect(hrefs).not.toContain("/courses");
    expect(hrefs).not.toContain("/teacher/sections");
    expect(hrefs).not.toContain("/teacher/attendance");
    expect(hrefs).not.toContain("/teacher/gradebook");
    expect(container.textContent).not.toContain("Manage courses");
    expect(container.textContent).not.toContain("waiting");
  });
});
