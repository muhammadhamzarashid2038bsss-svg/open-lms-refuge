// @vitest-environment happy-dom

import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SpreadsheetReport } from "@/components/spreadsheet-report";
import { SpreadsheetTools } from "@/components/spreadsheet-tools";
import { buildAttendanceFile, buildGradebookFile, buildRosterFile } from "@/lib/spreadsheet/build";

let root: Root;
let container: HTMLDivElement;

const names = {
  centerName: "Harbour Centre",
  groupName: "Morning group",
  subjectTitle: "English",
  madeOn: "2026-12-16",
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

function render(node: ReactNode) {
  act(() => {
    root.render(node);
  });
}

describe("spreadsheet print views", () => {
  it("prints the selected roster, centre, group, and subject", () => {
    const file = buildRosterFile({
      ...names,
      learners: [{ learnerCode: "L-1", displayName: "Ada", status: "ACTIVE" }],
    });
    render(<SpreadsheetReport file={file} />);
    const text = container.textContent ?? "";
    expect(text).toContain("Learner roster");
    expect(text).toContain("Harbour Centre");
    expect(text).toContain("Morning group");
    expect(text).toContain("English");
    expect(text).toContain("Prepared 2026-12-16");
    expect(text).toContain("L-1");
    expect(text).toContain("Ada");
    expect(text).toContain("Active");
    expect(container.querySelector("nav")).toBeNull();
    expect(container.querySelector("thead")).not.toBeNull();
    expect(container.querySelector("tbody tr")?.className).toContain("break-inside-avoid");
    expect(hiddenControls().length).toBeGreaterThan(0);
    const headings = [...container.querySelectorAll("th")].map((cell) => cell.textContent);
    expect(headings.join(" ")).not.toContain("Risk");
    expect(headings.join(" ")).not.toContain("Note");
  });

  it("prints the attendance dates and the gradebook marks that were selected", () => {
    const attendance = buildAttendanceFile({
      ...names,
      from: "2026-03-01",
      to: "2026-03-07",
      learners: [
        {
          id: "learner-1",
          learnerCode: "L-4",
          displayName: "Nyein",
          enrolledOn: "2026-01-01",
          status: "ACTIVE",
          withdrawnOn: null,
          completedOn: null,
        },
      ],
      sessions: [{ sessionDate: "2026-03-02", cancelled: false, marks: [] }],
    });
    render(<SpreadsheetReport file={attendance} />);
    let text = container.textContent ?? "";
    expect(text).toContain("Attendance sheet");
    expect(text).toContain("Dates: 2026-03-01 to 2026-03-07");
    expect(text).toContain("L-4");
    expect(text).toContain("Not recorded");
    expect(text).toContain("Morning group");
    expect(text).toContain("English");

    const gradebook = buildGradebookFile({
      ...names,
      subjectTitle: "Maths",
      learners: [{ id: "learner-1", learnerCode: "L-8", displayName: "Soe" }],
      assignments: [{ id: "assignment-1", title: "Quiz", maxPoints: "10.00" }],
      marks: [],
    });
    render(<SpreadsheetReport file={gradebook} />);
    text = container.textContent ?? "";
    expect(text).toContain("Gradebook");
    expect(text).toContain("Maths");
    expect(text).toContain("Quiz");
    expect(text).toContain("L-8");
    expect(text).toContain("Soe");
    expect(text).toContain("10.00");
    expect(text).toContain("Ungraded");
    expect(text).not.toContain("academic");
  });

  it("hides navigation and interactive controls from the printed page", () => {
    const file = buildRosterFile({ ...names, learners: [] });
    render(<SpreadsheetReport file={file} />);
    expect(container.querySelector("nav")).toBeNull();
    expect(container.textContent).toContain("No records in this selection.");
    for (const control of hiddenControls()) {
      expect(control.closest("[class*='print:hidden']")).not.toBeNull();
    }
    const back = [...container.querySelectorAll("a")].find((item) => item.textContent?.includes("Spreadsheet tools"));
    expect(back?.getAttribute("href")).toBe("/spreadsheet");
    expect(back?.closest(".print\\:hidden, [class*='print:hidden']")).not.toBeNull();
  });
});

describe("spreadsheet tools", () => {
  const offerings = [{ id: "11111111-1111-4111-8111-111111111111", label: "English — Morning group" }];

  it("offers a group choice, a CSV download, and a print report for each section", () => {
    render(<SpreadsheetTools offerings={offerings} error={null} />);
    expect(container.querySelector("#roster")).not.toBeNull();
    expect(container.querySelector("#attendance")).not.toBeNull();
    expect(container.querySelector("#gradebook")).not.toBeNull();
    expect(container.textContent).toContain("Learner roster");
    expect(container.textContent).toContain("Attendance records");
    expect(container.textContent).toContain("Gradebook");
    const actions = [...container.querySelectorAll("button")].map((button) => button.getAttribute("formaction"));
    expect(actions).toEqual([
      "/api/spreadsheet/roster",
      "/spreadsheet/print/roster",
      "/api/spreadsheet/attendance",
      "/spreadsheet/print/attendance",
      "/api/spreadsheet/gradebook",
      "/spreadsheet/print/gradebook",
    ]);
    expect(container.querySelector("a[href='/export']")).toBeNull();
    expect(container.textContent).not.toContain("Grant export");
    expect(container.querySelector("input[name='from']")).not.toBeNull();
    expect(container.querySelector("select[name='offering']")).not.toBeNull();
    expect(container.querySelector("nav")).toBeNull();
  });
});

function hiddenControls(): Element[] {
  return [...container.querySelectorAll("a, button")].filter((item) => item.className.includes("print:hidden") || Boolean(item.closest("[class*='print:hidden']")));
}
