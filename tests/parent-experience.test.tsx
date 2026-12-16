// @vitest-environment happy-dom

import { readFileSync } from "node:fs";
import path from "node:path";
import { act, type ReactNode } from "react";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ParentChildView, ParentHomeView } from "@/components/parent-views";
import type { ParentChildCard, ParentChildPage } from "@/lib/data/parent-portal";
import { translatorFor } from "@/lib/i18n/translate";
import { classDayBucket, chooseNextMeeting, comingClasses, formatFamilyClock, formatFamilyDate, parentGreetingName, recordedAttendance } from "@/lib/lms/parent-view";
import { zonedDateTimeToUtc } from "@/lib/lms/timetable";

const t = translatorFor("en");

function card(partial: Partial<ParentChildCard> & Pick<ParentChildCard, "linkId" | "displayName">): ParentChildCard {
  return {
    learnerCode: "LNR-0099",
    ageBand: "AGE_9_11",
    groups: [],
    subjects: [],
    nextClass: null,
    homeworkTotal: 0,
    homeworkHandedIn: 0,
    waitingCount: 0,
    ...partial,
  };
}

function childPage(): ParentChildPage {
  return {
    kind: "ok",
    linkId: "link-1",
    displayName: "Nyein",
    learnerCode: "LNR-0099",
    ageBand: "AGE_9_11",
    groups: ["Morning group"],
    subjects: ["English"],
    attendance: [
      mark("a1", "ABSENT", "Fri 16 Dec", "Dec 2026"),
      mark("a2", "PRESENT", "Thu 15 Dec", "Dec 2026"),
      mark("a3", "LATE", "Wed 14 Dec", "Dec 2026"),
      mark("a4", "PRESENT", "Thu 20 Nov", "Nov 2026"),
    ],
    grades: [
      grade("shared", "Reading check", "graded", "65.00"),
      grade("shared", "Reading check copy", "graded", "1.00"),
      grade("g2", "Second mark", "graded", "70.00"),
      grade("g3", "Third mark", "graded", "80.00"),
      grade("g4", "Fourth mark", "graded", "90.00"),
      grade("g5", "Fifth mark", "graded", "40.00"),
      grade("paper", "Listening check", "ungraded", null),
      grade("awaiting", "Story sheet", "ungraded", null),
    ],
    homework: [
      { assignmentId: "shared", title: "Reading check", dueLabel: "20 Dec 2026 4:00 pm", received: true },
      { assignmentId: "sheet", title: "Word list", dueLabel: null, received: false },
      { assignmentId: "awaiting", title: "Story sheet", dueLabel: null, received: true },
      { assignmentId: "other-title", title: "Poster", dueLabel: null, received: true },
    ],
    classes: [
      klass("earlier", "earlier", "Wed 16 Dec"),
      ...[1, 2, 3, 4, 5].map((number) => klass(`class-${number}`, "later", `${number} Jan`)),
    ],
  };
}

function grade(
  assignmentId: string,
  title: string,
  state: "graded" | "ungraded",
  points: string | null,
): ParentChildPage["grades"][number] {
  return { assignmentId, title, subject: "English", maxPoints: "100.00", state, points };
}

function mark(
  sessionId: string,
  status: ParentChildPage["attendance"][number]["status"],
  dateLabel: string,
  monthLabel: string,
): ParentChildPage["attendance"][number] {
  return { sessionId, when: dateLabel, dateLabel, monthLabel, subject: "English", group: "Morning group", status };
}

function klass(sessionId: string, when: string, dateLabel: string): ParentChildPage["classes"][number] {
  return {
    sessionId,
    when,
    dateLabel,
    timeLabel: "2:00 pm–3:00 pm",
    subject: sessionId === "earlier" ? "Earlier maths" : `Class ${sessionId.split("-")[1]}`,
    group: "Morning group",
  };
}

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(node: ReactNode) {
  act(() => {
    root.render(node);
  });
}

describe("parent family pages", () => {
  it("shows each child with the next class and the learning button", () => {
    render(
      <ParentHomeView
        t={t}
        childCards={[
          card({
            linkId: "link-1",
            displayName: "Nyein",
            groups: ["Internal group code"],
            nextClass: { subject: "English", dateLabel: "today", timeLabel: "2:00 pm", group: "Morning group" },
            homeworkTotal: 2,
            homeworkHandedIn: 2,
            waitingCount: 0,
          }),
          card({ linkId: "link-2", displayName: "Hla", learnerCode: "LNR-0100", homeworkTotal: 3, homeworkHandedIn: 1, waitingCount: 2 }),
        ]}
      />,
    );
    const text = container.textContent ?? "";
    expect(text).toContain("Your children");
    expect(text).toContain("Today, 2:00 pm");
    expect(text).toContain("See Nyein's learning");
    expect(text).toContain("See Hla's learning");
    expect(text).toContain("All handed in");
    expect(text).toContain("2 still to hand in");
    expect(text).toContain("Nothing waiting");
    expect(text).toContain("2 pieces of work");
    expect(text).toContain("Waiting to be marked");
    expect(text).toContain("No classes are planned yet");
    expect(text).not.toContain("LNR-0099");
    expect(text).not.toContain("Internal group code");
    expect(text).not.toContain("Welcome.");
    expect(text).not.toContain("%");
    const action = container.querySelector("a[href='/parent/children/link-1']");
    expect(action?.className).toContain("family-button");
  });

  it("explains an empty child list without a technical error", () => {
    render(<ParentHomeView t={t} childCards={[]} />);
    const text = container.textContent ?? "";
    expect(text).toContain("No children are linked to this account yet");
    expect(text).not.toContain("Error");
    expect(text).not.toContain("null");
  });

  it("keeps the attendance sentence free of a rate and shows a handed-in chip only for the same assignment", () => {
    render(<ParentChildView page={childPage()} t={t} />);
    const text = container.textContent ?? "";
    expect(text).toContain("Homework and results");
    expect(text).toContain("Whether your child came to class");
    expect(text).toContain("Counted from the classes where attendance was taken.");
    expect(text).not.toContain("Attendance has been recorded");
    expect(text).not.toMatch(/\d+\s+of\s+\d+/);
    expect(text).not.toContain("%");
    expect(container.querySelector("[role='progressbar']")).toBeNull();
    expect(container.querySelector("[role='img']")).toBeNull();
    expect(text).not.toContain("No due date set");
    expect(text).not.toContain("Reading check copy");
    expect(text.split("Reading check").length - 1).toBe(1);
    expect(text).toContain("65 out of 100");
    expect(text).toContain("points");
    expect(text).not.toContain("Earlier maths");
    const headings = [...container.querySelectorAll("#family-work h3")].map((node) => node.textContent ?? "");
    const headingTotal = headings.reduce((sum, heading) => sum + Number(/\((\d+)\)/.exec(heading)?.[1] ?? 0), 0);
    const seeAll = container.querySelector("#family-work .family-expander");
    expect(seeAll?.textContent).toContain("See all (");
    const count = Number(/\((\d+)\)/.exec(seeAll?.textContent ?? "")?.[1] ?? 0);
    expect(headingTotal).toBe(count);
    expect(container.querySelectorAll("#family-work .family-work-row").length).toBeLessThan(count);
    const chip = container.querySelector(".family-chip-in");
    expect(chip?.closest(".family-work-row")?.textContent).toContain("Story sheet");
    expect(chip?.closest(".family-work-row")?.textContent).not.toContain("Poster");
    expect(container.querySelectorAll(".family-chip-in")).toHaveLength(1);
    expect(text).toContain("Not handed in yet");
    expect(text).toContain("← All children");
    expect(text).not.toContain("LNR-0099");
    expect(text).not.toContain("ILLNESS");
  });

  it("counts only saved attendance and leaves zero categories out of the sentence", () => {
    const summary = recordedAttendance([{ status: "PRESENT" }, { status: "PRESENT" }, { status: "ABSENT" }]);
    expect(summary.total).toBe(3);
    expect(summary.parts.map((part) => part.status)).toEqual(["PRESENT", "ABSENT"]);
    const onlyPresent = recordedAttendance([{ status: "PRESENT" }]);
    expect(onlyPresent.parts.map((part) => part.status)).toEqual(["PRESENT"]);
  });

  it("picks the class whose end has not passed, including one that is underway", () => {
    const zone = "UTC";
    const at = (day: number, hour: number, minute: number) =>
      zonedDateTimeToUtc({ year: 2026, month: 12, day, hour, minute }, zone)!;
    const morning = { id: "morning", startsAt: at(16, 9, 0), endsAt: at(16, 10, 30) };
    const afternoon = { id: "afternoon", startsAt: at(16, 14, 0), endsAt: at(16, 15, 0) };
    expect(chooseNextMeeting([morning, afternoon], at(16, 8, 0))?.id).toBe("morning");
    expect(chooseNextMeeting([morning, afternoon], at(16, 10, 0))?.id).toBe("morning");
    expect(chooseNextMeeting([morning, afternoon], at(16, 12, 0))?.id).toBe("afternoon");
    expect(chooseNextMeeting([morning, afternoon], at(16, 14, 55))?.id).toBe("afternoon");
    expect(chooseNextMeeting([morning, afternoon], at(16, 15, 30))).toBeNull();
    const overnight = { id: "overnight", startsAt: at(16, 23, 0), endsAt: at(17, 1, 0) };
    const nextDay = { id: "next-day", startsAt: at(17, 9, 0), endsAt: at(17, 10, 0) };
    expect(chooseNextMeeting([overnight, nextDay], at(17, 0, 30))?.id).toBe("overnight");
    const yangon = "Asia/Yangon";
    const local = (hour: number, minute: number) => zonedDateTimeToUtc({ year: 2026, month: 12, day: 16, hour, minute }, yangon)!;
    const ended = classDayBucket(local(9, 0), local(10, 30), yangon, local(14, 55));
    const underway = classDayBucket(local(14, 0), local(15, 0), yangon, local(14, 55));
    expect(ended).toBe("earlier");
    expect(underway).toBe("today");
    expect(comingClasses([{ when: "earlier" }, { when: "today" }])).toEqual([{ when: "today" }]);
    expect(formatFamilyClock("14:00")).toBe("2:00 pm");
    expect(formatFamilyClock("00:15")).toBe("12:15 am");
    expect(formatFamilyClock("14:00", "my")).toBe("2:00 နေ့လယ်");
    expect(formatFamilyClock("09:00", "my")).toBe("9:00 မနက်");
    expect(formatFamilyDate({ year: 2026, month: 12, day: 18 }, "my")).toContain("သောကြာ");
    expect(formatFamilyDate({ year: 2026, month: 12, day: 18 }, "en")).toContain("Fri");
  });

  it("shows Myanmar interface labels and leaves the child's own words unchanged", () => {
    const my = translatorFor("my");
    render(<ParentChildView page={childPage()} t={my} />);
    const text = container.textContent ?? "";
    expect(text).toContain("အခု");
    expect(text).toContain("တက်ရောက်မှု");
    expect(text).toContain("အိမ်စာနှင့် ရလဒ်");
    expect(text).toContain("အားလုံး ကြည့်မည်");
    expect(text).not.toContain("Right now");
    expect(text).not.toContain("Attendance");
    expect(text).not.toContain("Homework and results");
    expect(text).toContain("Nyein");
    expect(text).toContain("Reading check");
    expect(text).toContain("English");
    expect(container.innerHTML).not.toContain("truncate");
    expect(container.innerHTML).not.toContain("ellipsis");
  });

  it("uses a real name and skips an email-shaped greeting", () => {
    expect(parentGreetingName("Daw Hla")).toBe("Daw Hla");
    expect(parentGreetingName("parent.test")).toBeNull();
    expect(parentGreetingName("parent@example.test")).toBeNull();
  });

  it("wraps a very long label instead of clipping it", () => {
    const long = "Nyein " + "child ".repeat(30);
    render(
      <ParentHomeView
        t={t}
        childCards={[card({ linkId: "link-1", displayName: long })]}
      />,
    );
    const name = container.querySelector("h2");
    expect(name?.textContent).toContain("child child");
    expect(name?.className ?? "").not.toContain("truncate");
    expect(container.innerHTML).not.toContain("ellipsis");
  });

  it("keeps the staff shell and private fields off the parent routes", () => {
    const files = [
      "app/(family)/layout.tsx",
      "app/(family)/parent/page.tsx",
      "app/(family)/parent/children/[linkId]/page.tsx",
      "components/parent-views.tsx",
      "lib/data/parent-portal.ts",
    ];
    const source = files.map((file) => readFileSync(path.join(process.cwd(), file), "utf8")).join("\n");
    expect(source).not.toContain("PhoneTools");
    expect(source).not.toContain("WelcomeBanner");
    expect(source).not.toContain("AppShell");
    expect(source).not.toContain("academicNote");
    expect(source).not.toContain("reasonCode");
    const views = readFileSync(path.join(process.cwd(), "components/parent-views.tsx"), "utf8");
    expect(views).not.toContain("learnerCode");
  });
});
