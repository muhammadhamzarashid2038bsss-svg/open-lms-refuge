// @vitest-environment happy-dom

import type { ReactNode } from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CenterPerformanceView, LearnerPerformanceView, SectionPerformanceView } from "../components/performance-dashboard";
import { Shell } from "../components/ui";
import type {
  AssignmentPerformanceRow,
  AttendanceRates,
  FileSummary,
  LearnerPerformance,
  LearnerReceiptTrend,
  SectionPerformance,
  SectionReceiptTrend,
  TrajectoryResult,
} from "../lib/lms/dashboard-metrics";

const morningId = "00000000-0000-4000-8000-0000000000b1";
const afternoonId = "00000000-0000-4000-8000-0000000000b2";
const learnerA = "00000000-0000-4000-8000-000000000022";
const learnerB = "00000000-0000-4000-8000-000000000023";
const readingId = "00000000-0000-4000-8000-000000000011";
const mapId = "00000000-0000-4000-8000-000000000012";

function rates(confirmedLabel: string, coverageLabel: string): AttendanceRates {
  return {
    eligibleSessions: 4,
    present: 3,
    late: 0,
    absent: 1,
    excused: 0,
    unmarked: 0,
    confirmedLabel,
    coverageLabel,
  };
}

function files(submittedLabel: string, overdueLabel: string): FileSummary {
  return { expected: 2, submitted: 1, overdue: 1, withDueDate: 2, submittedLabel, overdueLabel };
}

function trajectory(label: TrajectoryResult["label"]): TrajectoryResult {
  return {
    label,
    settledCount: 2,
    windowCount: 2,
    earlierMedian: 70,
    laterMedian: 80,
    difference: 10,
    explanation: "Later settled marks are higher than earlier settled marks.",
  };
}

function emptySectionReceipts(): SectionReceiptTrend {
  return {
    rows: [],
    receivedByNowLabel: "0.0%",
    comparisonNote: "No due file assignments yet.",
    scopeNote: "Received by now counts files the server has stored.",
  };
}

function emptyLearnerReceipts(): LearnerReceiptTrend {
  return {
    rows: [],
    receivedByNowLabel: "0 of 0",
    comparisonNote: "No due file assignments yet.",
    scopeNote: "Received by now counts files the server has stored.",
  };
}

function learner(id: string, displayName: string, learnerCode: string, gradeAverageLabel: string, trajectoryLabel: TrajectoryResult["label"]): LearnerPerformance {
  return {
    id,
    learnerCode,
    displayName,
    gradeAverageLabel,
    awaitingGrade: displayName.endsWith("01") ? 1 : 0,
    graded: 1,
    needsReview: 0,
    files: files(displayName.endsWith("01") ? "1 of 2" : "2 of 2", displayName.endsWith("01") ? "1" : "0"),
    attendance: rates(displayName.endsWith("01") ? "80.0%" : "100.0%", displayName.endsWith("01") ? "75.0%" : "100.0%"),
    cancelledLeftOut: 0,
    futureLeftOut: 1,
    trajectory: trajectory(trajectoryLabel),
    rows: [],
    sessions: [],
    receipts: emptyLearnerReceipts(),
  };
}

function section(learners: LearnerPerformance[], receipts: SectionReceiptTrend = emptySectionReceipts()): SectionPerformance {
  return {
    sectionId: morningId,
    sectionName: "Morning Group",
    courseTitle: "Demo English",
    gradeAverageLabel: "50.0%",
    learnersInAverage: learners.length,
    awaitingGrade: 1,
    needsReview: 0,
    files: files("1 of 2", "1"),
    attendance: rates("80.0%", "75.0%"),
    cancelledSessions: 0,
    futureSessions: 1,
    trajectoryCounts: { Improving: 1, Steady: 0, Declining: 0, "Insufficient data": learners.length === 0 ? 0 : 1 },
    learners,
    receipts,
    rule: "Trajectory compares later settled marks with earlier settled marks.",
    clockLabel: null,
  };
}

function assignment(id: string, title: string, gradeStatus: AssignmentPerformanceRow["gradeStatus"], fileStatusLabel: string): AssignmentPerformanceRow {
  return {
    assignmentId: id,
    title,
    kindLabel: title === "Reading sheet" ? "Digital" : "Both",
    dueLabel: title === "Reading sheet" ? "2026-02-01" : "2026-02-08",
    maxPoints: title === "Reading sheet" ? "10.00" : "20.00",
    pointsLabel: title === "Reading sheet" ? "8.00" : "Awaiting grade",
    percentLabel: title === "Reading sheet" ? "80.0%" : "—",
    gradeStatus,
    fileStatusLabel,
    expectsFile: true,
    submittedFile: fileStatusLabel === "Submitted",
    hasDueDate: true,
    overdue: fileStatusLabel !== "Submitted",
  };
}

function show(node: ReactNode) {
  document.body.innerHTML = renderToStaticMarkup(node);
}

function layout(name: string, kind: "table" | "phone"): HTMLElement {
  const node = document.querySelector(`[data-performance-table='${name}'][data-performance-layout='${kind}']`);
  if (!(node instanceof HTMLElement)) throw new Error(`missing ${kind} layout for ${name}`);
  return node;
}

function usualHeadingClass(html: string): string {
  return html.match(/<h1 class="([^"]*)"/)?.[1] ?? "";
}

function expectBackLink(label: string, href: string) {
  const link = [...document.querySelectorAll("a")].find((node) => node.textContent === label);
  expect(link?.getAttribute("href")).toBe(href);
  const column = link?.closest("[class~='max-w-3xl']");
  expect(column).not.toBeNull();
  expect(column?.className).toContain("w-full");
  expect(column?.className).toContain("xl:mx-auto");
  expect(column?.className).not.toContain("text-center");
  expect(link?.className).not.toContain("text-center");
}

function expectReadingWidth(name: string, sample: string) {
  expect(layout(name, "table").closest("[class~='max-w-3xl']")).toBeNull();
  expect(layout(name, "table").className).not.toContain("xl:mx-auto");
  expect(layout(name, "phone").closest("[class~='max-w-3xl']")).toBeNull();
  const text = [...document.querySelectorAll("p, h2")].find((node) => node.textContent?.includes(sample));
  const column = text?.closest("[class~='max-w-3xl']");
  expect(column).not.toBeNull();
  expect(column?.className).toContain("w-full");
  expect(column?.className).toContain("xl:mx-auto");
  expect(column?.className).not.toContain("text-center");
}

function headings(name: string): string[] {
  return [...layout(name, "table").querySelectorAll("thead th")].map((cell) => cell.textContent ?? "");
}

function expectPhoneLabels(name: string, columns: readonly string[]) {
  const phone = layout(name, "phone");
  expect(phone.className).toContain("xl:hidden");
  expect(phone.className).not.toContain("md:hidden");
  expect(phone.closest("[class*='overflow-x-auto']")).toBeNull();
  const blocks = [...phone.querySelectorAll("section")];
  expect(blocks.length).toBeGreaterThan(0);
  for (const block of blocks) {
    expect(block.className).toContain("xl:hidden");
    expect(block.closest("[class*='overflow-x-auto']")).toBeNull();
    const text = block.textContent ?? "";
    expect(text).toContain(columns[0]);
    for (const column of columns.slice(1)) expect(text).toContain(`${column}:`);
  }
  const table = layout(name, "table");
  expect(table.className).toContain("hidden");
  expect(table.className).toContain("xl:block");
  expect(table.className).not.toContain("md:block");
  expect(table.className).not.toContain("overflow-x-auto");
  expect(table.querySelector("table")?.className).toContain("table-fixed");
  expect(table.querySelector("table")?.className).toContain("break-words");
  expect(headings(name)).toEqual([...columns]);
}

const performancePages = [
  "app/(signed)/director/performance/page.tsx",
  "app/(signed)/director/sections/[sectionId]/performance/page.tsx",
  "app/(signed)/director/sections/[sectionId]/performance/[learnerId]/page.tsx",
  "app/(signed)/teacher/sections/[sectionId]/performance/page.tsx",
  "app/(signed)/teacher/sections/[sectionId]/performance/[learnerId]/page.tsx",
];

describe("performance dashboard layouts", () => {
  it("widens only the performance pages once the screen can hold the tables", () => {
    const performance = renderToStaticMarkup(
      <Shell wide="performance" title="Center performance" lede="You see this center only.">
        Rows
      </Shell>,
    );
    expect(performance).toContain("max-w-3xl");
    expect(performance).toContain("xl:max-w-6xl");
    expect(performance).not.toContain("xl:max-w-7xl");
    expect(performance).toMatch(/<h1 class="[^"]*\bw-full\b[^"]*\bmax-w-3xl\b[^"]*\bxl:mx-auto\b/);
    expect(performance).toMatch(/<p class="[^"]*\bw-full\b[^"]*\bmax-w-3xl\b[^"]*\bxl:mx-auto\b[^"]*">You see this center only/);
    expect(performance).not.toMatch(/<h1 class="[^"]*\btext-center\b/);
    const usual = renderToStaticMarkup(
      <Shell wide title="Audit log">
        Rows
      </Shell>,
    );
    expect(usualHeadingClass(usual)).not.toContain("max-w-3xl");
    expect(usual).toContain("max-w-3xl");
    expect(usual).not.toContain("xl:max-w-6xl");
    const narrow = renderToStaticMarkup(<Shell title="Home">Rows</Shell>);
    expect(narrow).toContain("max-w-lg");
    expect(narrow).not.toContain("xl:max-w-6xl");
    for (const page of performancePages) {
      expect(readFileSync(join(process.cwd(), page), "utf8")).toContain('wide="performance"');
    }
    const centerPage = readFileSync(join(process.cwd(), performancePages[0]), "utf8");
    expect(centerPage).toMatch(
      /<p className="w-full max-w-3xl text-lg xl:mx-auto">\s*<Link className="underline" href="\/director">\s*Back to center home\s*<\/Link>/,
    );
  });

  it("keeps the centre table and labels every field on a phone", () => {
    show(
      <CenterPerformanceView
        sections={[
          section([learner(learnerA, "Demo Learner 01", "LNR-0001", "80.0%", "Improving")], {
            ...emptySectionReceipts(),
            rows: [],
          }),
          {
            ...section([]),
            sectionId: afternoonId,
            sectionName: "Afternoon Group",
            courseTitle: "Demo Numbers",
            gradeAverageLabel: "40.0%",
            attendance: rates("50.0%", "25.0%"),
            files: files("0 of 1", "1"),
            trajectoryCounts: { Improving: 0, Steady: 2, Declining: 1, "Insufficient data": 3 },
          },
        ]}
        sectionHref={(sectionId) => `/director/sections/${sectionId}/performance`}
      />,
    );
    const columns = ["Section", "Grade average", "Attendance rate", "Attendance coverage", "Overdue files", "Improving", "Steady", "Declining", "Insufficient data"];
    expectPhoneLabels("center", columns);
    const phone = layout("center", "phone").textContent ?? "";
    const table = layout("center", "table").textContent ?? "";
    expect(phone.indexOf("Morning Group")).toBeLessThan(phone.indexOf("Afternoon Group"));
    expect(table.indexOf("Morning Group")).toBeLessThan(table.indexOf("Afternoon Group"));
    expect(phone).toContain("Grade average: 50.0%");
    expect(phone).toContain("Attendance rate: 50.0%");
    expect(phone).toContain("Attendance coverage: 25.0%");
    expect(phone).toContain("Overdue files: 1");
    expect(phone).toContain("Improving: 0");
    expect(phone).toContain("Steady: 2");
    expect(phone).toContain("Declining: 1");
    expect(phone).toContain("Insufficient data: 3");
    expect(phone).toContain("Demo Numbers");
    expect(table).toContain("Demo English");
    expect(layout("center", "phone").querySelector("a")?.getAttribute("href")).toBe(`/director/sections/${morningId}/performance`);
    expect(layout("center", "table").querySelector("a")?.getAttribute("href")).toBe(`/director/sections/${morningId}/performance`);
    expect(layout("center", "table").querySelector("caption")?.textContent).toBe("Performance for each section in this center.");
    expect(layout("center", "table").querySelector("th")?.className).not.toContain("sticky");
    expectReadingWidth("center", "A section does not receive one label of its own");
  });

  it("keeps an empty centre message and no table", () => {
    show(<CenterPerformanceView sections={[]} sectionHref={() => "/director/performance"} />);
    expect(document.body.textContent).toContain("No sections yet.");
    expect(document.querySelector("table")).toBeNull();
    expect(document.querySelector("[data-performance-layout='phone']")).toBeNull();
  });

  it("keeps section learner links for the teacher and the director", () => {
    const learners = [
      learner(learnerA, "Demo Learner 01", "LNR-0001", "80.0%", "Improving"),
      learner(learnerB, "Demo Learner 02", "LNR-0002", "40.0%", "Insufficient data"),
    ];
    const model = section(learners, {
      rows: [
        { assignmentId: readingId, title: "Reading sheet", dueLabel: "2026-02-01", expectedLabel: "2", receivedLabel: "1", rateLabel: "50.0%" },
        { assignmentId: mapId, title: "Map sheet", dueLabel: "2026-02-08", expectedLabel: "2", receivedLabel: "2", rateLabel: "100.0%" },
      ],
      receivedByNowLabel: "75.0%",
      comparisonNote: "Later receipts are higher.",
      scopeNote: "Received by now counts files the server has stored.",
    });
    const columns = ["Learner", "Grade average", "Awaiting grade", "Files submitted", "Overdue files", "Attendance rate", "Attendance coverage", "Trajectory"];
    show(
      <SectionPerformanceView
        model={model}
        backHref="/teacher"
        backLabel="Back to teacher home"
        learnerHref={(learnerId) => `/teacher/sections/${morningId}/performance/${learnerId}`}
      />,
    );
    expectPhoneLabels("section-learners", columns);
    expect(layout("section-learners", "phone").querySelector("a")?.getAttribute("href")).toBe(`/teacher/sections/${morningId}/performance/${learnerA}`);
    expect(layout("section-learners", "table").querySelector("a")?.getAttribute("href")).toBe(`/teacher/sections/${morningId}/performance/${learnerA}`);
    const phone = layout("section-learners", "phone").textContent ?? "";
    const tableText = layout("section-learners", "table").textContent ?? "";
    expect(phone.indexOf("Demo Learner 01")).toBeLessThan(phone.indexOf("Demo Learner 02"));
    expect(tableText.indexOf("Demo Learner 01")).toBeLessThan(tableText.indexOf("Demo Learner 02"));
    expect(phone).toContain("LNR-0001");
    expect(phone).toContain("Grade average: 80.0%");
    expect(phone).toContain("Awaiting grade: 1");
    expect(phone).toContain("Files submitted: 1 of 2");
    expect(phone).toContain("Overdue files: 1");
    expect(phone).toContain("Attendance rate: 80.0%");
    expect(phone).toContain("Attendance coverage: 75.0%");
    expect(phone).toContain("Trajectory: Improving");
    expect(phone).toContain("Trajectory: Insufficient data");
    expect(layout("section-learners", "table").querySelector("th")?.className).toContain("sticky");
    expect(layout("section-learners", "table").querySelector("caption")?.className).toContain("sr-only");
    expectReadingWidth("section-learners", "Trajectory compares later settled marks");
    expectReadingWidth("section-receipts", "File receipts over time");
    expectPhoneLabels("section-receipts", ["Assignment", "Due", "Expected files", "Received", "Received by now"]);
    const receipts = layout("section-receipts", "phone").textContent ?? "";
    expect(receipts.indexOf("Reading sheet")).toBeLessThan(receipts.indexOf("Map sheet"));
    expect(receipts).toContain("Expected files: 2");
    expect(receipts).toContain("Received: 1");
    expect(receipts).toContain("Received by now: 50.0%");
    expectBackLink("Back to teacher home", "/teacher");

    show(
      <SectionPerformanceView
        model={model}
        backHref="/director/performance"
        backLabel="Back to center performance"
        learnerHref={(learnerId) => `/director/sections/${morningId}/performance/${learnerId}`}
      />,
    );
    expect(layout("section-learners", "phone").querySelector("a")?.getAttribute("href")).toBe(`/director/sections/${morningId}/performance/${learnerA}`);
    expect(layout("section-learners", "table").querySelector("a")?.getAttribute("href")).toBe(`/director/sections/${morningId}/performance/${learnerA}`);
    expectBackLink("Back to center performance", "/director/performance");
  });

  it("keeps the section empty messages", () => {
    show(
      <SectionPerformanceView
        model={section([])}
        backHref="/teacher"
        backLabel="Back to teacher home"
        learnerHref={() => "/teacher"}
      />,
    );
    expect(document.body.textContent).toContain("No learner is enrolled in this section.");
    expect(document.body.textContent).toContain("This section has no digital file assignment yet.");
    expect(document.querySelector("[data-performance-table='section-learners']")).toBeNull();
    expect(document.querySelector("[data-performance-table='section-receipts']")).toBeNull();
  });

  it("labels learner assignments, receipts, and sessions on a phone", () => {
    const person = learner(learnerA, "Demo Learner 01", "LNR-0001", "80.0%", "Improving");
    person.rows = [
      assignment(readingId, "Reading sheet", "Graded", "Submitted"),
      assignment(mapId, "Map sheet", "Awaiting grade", "Waiting to upload"),
    ];
    person.receipts = {
      rows: [
        { assignmentId: readingId, title: "Reading sheet", dueLabel: "2026-02-01", result: "Received", receivedOnLabel: "2026-02-02" },
        { assignmentId: mapId, title: "Map sheet", dueLabel: "2026-02-08", result: "Not received", receivedOnLabel: "Not received" },
      ],
      receivedByNowLabel: "1 of 2",
      comparisonNote: "Later receipts are lower.",
      scopeNote: "Received by now counts files the server has stored.",
    };
    person.sessions = [
      { sessionId: "00000000-0000-4000-8000-000000000031", title: "Morning class", whenLabel: "2026-02-01", statusLabel: "Present" },
      { sessionId: "00000000-0000-4000-8000-000000000032", title: "Map class", whenLabel: "2026-02-08", statusLabel: "Unmarked" },
    ];
    show(
      <LearnerPerformanceView
        sectionName="Morning Group"
        courseTitle="Demo English"
        learner={person}
        backHref={`/teacher/sections/${morningId}/performance`}
        backLabel="Back to section performance"
      />,
    );
    expectPhoneLabels("learner-assignments", ["Assignment", "Kind", "Due", "Maximum", "Mark", "Percent", "Grade", "File"]);
    const assignments = layout("learner-assignments", "phone").textContent ?? "";
    const assignmentTable = layout("learner-assignments", "table").textContent ?? "";
    expect(assignments.indexOf("Reading sheet")).toBeLessThan(assignments.indexOf("Map sheet"));
    expect(assignmentTable.indexOf("Reading sheet")).toBeLessThan(assignmentTable.indexOf("Map sheet"));
    expect(assignments).toContain("Kind: Digital");
    expect(assignments).toContain("Due: 2026-02-01");
    expect(assignments).toContain("Maximum: 10.00");
    expect(assignments).toContain("Mark: 8.00");
    expect(assignments).toContain("Percent: 80.0%");
    expect(assignments).toContain("Grade: Graded");
    expect(assignments).toContain("Grade: Awaiting grade");
    expect(assignments).toContain("File: Submitted");
    expect(assignments).toContain("File: Waiting to upload");
    expectReadingWidth("learner-assignments", "Needs review marks are shown");
    expectReadingWidth("learner-receipts", "File receipts over time");
    expectReadingWidth("learner-sessions", "Eligible sessions");
    expect(layout("learner-assignments", "table").querySelector("tbody th")?.className).not.toContain("sticky");

    expectPhoneLabels("learner-receipts", ["Assignment", "Due", "Result", "Received on"]);
    const receipts = layout("learner-receipts", "phone").textContent ?? "";
    expect(receipts.indexOf("Reading sheet")).toBeLessThan(receipts.indexOf("Map sheet"));
    expect(receipts).toContain("Result: Received");
    expect(receipts).toContain("Received on: 2026-02-02");
    expect(receipts).toContain("Result: Not received");

    expectPhoneLabels("learner-sessions", ["Date", "Class", "Current status"]);
    const sessions = layout("learner-sessions", "phone").textContent ?? "";
    const sessionTable = layout("learner-sessions", "table");
    expect(sessions.indexOf("Morning class")).toBeLessThan(sessions.indexOf("Map class"));
    expect(sessions).toContain("Date");
    expect(sessions).toContain("2026-02-01");
    expect(sessions).toContain("Class: Morning class");
    expect(sessions).toContain("Current status: Present");
    expect(sessions).toContain("Current status: Unmarked");
    expect(sessionTable.querySelector("tbody th")).toBeNull();
    expect(sessionTable.querySelectorAll("tbody td")).toHaveLength(6);
    expectBackLink("Back to section performance", `/teacher/sections/${morningId}/performance`);
    show(
      <LearnerPerformanceView
        sectionName="Morning Group"
        courseTitle="Demo English"
        learner={person}
        backHref={`/director/sections/${morningId}/performance`}
        backLabel="Back to section performance"
      />,
    );
    expectBackLink("Back to section performance", `/director/sections/${morningId}/performance`);
  });

  it("keeps the learner empty messages", () => {
    show(
      <LearnerPerformanceView
        sectionName="Morning Group"
        courseTitle="Demo English"
        learner={learner(learnerA, "Demo Learner 01", "LNR-0001", "No graded work", "Insufficient data")}
        backHref="/teacher"
        backLabel="Back to section performance"
      />,
    );
    expect(document.body.textContent).toContain("This section has no assignment yet.");
    expect(document.body.textContent).toContain("This section has no digital file assignment yet.");
    expect(document.querySelector("[data-performance-table='learner-assignments']")).toBeNull();
    expect(document.querySelector("[data-performance-table='learner-receipts']")).toBeNull();
    expect(document.querySelector("[data-performance-table='learner-sessions']")).toBeNull();
  });
});
