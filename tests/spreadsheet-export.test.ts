import { describe, expect, it } from "vitest";
import type { Actor } from "@/lib/auth/permissions";
import { canExportSpreadsheet } from "@/lib/auth/permissions";
import { isPlainPrintPath } from "@/lib/print-path";
import {
  beginSpreadsheetExport,
  gateSpreadsheetExport,
  spreadsheetOfferingLookup,
  spreadsheetTarget,
} from "@/lib/spreadsheet/access";
import {
  ATTENDANCE_HEADINGS,
  GRADEBOOK_HEADINGS,
  ROSTER_HEADINGS,
  attendanceWindow,
  buildAttendanceFile,
  buildGradebookFile,
  buildRosterFile,
  enrolmentCoversDate,
} from "@/lib/spreadsheet/build";
import { csvField, toCsv } from "@/lib/spreadsheet/csv";
import { spreadsheetFailureResponse, spreadsheetFileResponse } from "@/lib/spreadsheet/http";

const OFFERING = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const CENTRE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_CENTRE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function actor(overrides: Partial<Actor> = {}): Actor {
  return {
    id: "teacher-1",
    role: "TEACHER",
    centerId: CENTRE,
    active: true,
    displayName: "Teacher",
    learnerId: null,
    assignedSectionIds: ["section-1"],
    assignedOfferingIds: [OFFERING],
    enrolledSectionIds: [],
    enrolledOfferingIds: [],
    ...overrides,
  };
}

function parseCsv(csv: string): string[][] {
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  const text = csv.slice(1);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (char === "\r" && text[index + 1] === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      index += 1;
      continue;
    }
    cell += char;
  }
  return rows;
}

const names = {
  centerName: "Harbour Centre",
  groupName: "Morning group",
  subjectTitle: "English",
  madeOn: "2026-12-16",
};

describe("spreadsheet csv", () => {
  it("quotes commas, quotes, and newlines and uses a BOM with CRLF rows", () => {
    const csv = toCsv(
      ["learner_code", "display_name"],
      [["L-1", 'Nyein, "So"'], ["L-2", "Line\nTwo"]],
    );
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.includes("\r\n")).toBe(true);
    expect(parseCsv(csv)).toEqual([
      ["learner_code", "display_name"],
      ["L-1", 'Nyein, "So"'],
      ["L-2", "Line\nTwo"],
    ]);
  });

  it("prefixes formula characters on text and keeps real marks as numbers", () => {
    expect(csvField("=1+1", false)).toBe("'=1+1");
    expect(csvField("+cmd", false)).toBe("'+cmd");
    expect(csvField("-note", false)).toBe("'-note");
    expect(csvField("@SUM(A1)", false)).toBe("'@SUM(A1)");
    expect(csvField("=a,b", false)).toBe(`"'=a,b"`);
    expect(csvField("18.50", true)).toBe("18.50");
    expect(csvField("", true)).toBe("");
    const csv = toCsv(GRADEBOOK_HEADINGS, [
      ["Morning group", "English", "=cmd|' /C calc'!A0", "L-1", "+Ada", "20.00", "18.50", "Recorded"],
      ["Morning group", "English", "Essay", "L-2", "@Bo", "20.00", "", "Ungraded"],
    ]);
    const rows = parseCsv(csv);
    expect(rows[1]?.[2]).toBe("'=cmd|' /C calc'!A0");
    expect(rows[1]?.[4]).toBe("'+Ada");
    expect(rows[1]?.[5]).toBe("20.00");
    expect(rows[1]?.[6]).toBe("18.50");
    expect(rows[2]?.[4]).toBe("'@Bo");
    expect(rows[2]?.[6]).toBe("");
    expect(csv).not.toContain(",=cmd");
    expect(csv).not.toContain(",+Ada");
    expect(csv).not.toContain(",@Bo");
  });
});

describe("spreadsheet files", () => {
  it("builds a roster with the selected subject and no private columns", () => {
    const file = buildRosterFile({
      ...names,
      learners: [
        { learnerCode: "L-2", displayName: "Bo", status: "WITHDRAWN" },
        { learnerCode: "L-1", displayName: "=Ada", status: "ACTIVE" },
        { learnerCode: "L-3", displayName: "Cho", status: "COMPLETED" },
      ],
    });
    expect(file.headings).toEqual([...ROSTER_HEADINGS]);
    expect(file.filename).toBe("learner-roster-morning-group-english-2026-12-16.csv");
    const rows = parseCsv(file.csv);
    expect(rows[0]).toEqual([...ROSTER_HEADINGS]);
    expect(rows.slice(1)).toEqual([
      ["L-1", "'=Ada", "Morning group", "Active", "English"],
      ["L-2", "Bo", "Morning group", "Withdrawn", "English"],
      ["L-3", "Cho", "Morning group", "Completed", "English"],
    ]);
    expect(file.csv).not.toContain("phone");
    expect(file.csv).not.toContain("risk");
    expect(file.csv).not.toContain("academic");
    expect(file.scope).toContain("Every enrolment");
  });

  it("builds attendance from the latest mark and states who is not recorded", () => {
    const learners = [
      {
        id: "learner-1",
        learnerCode: "L-1",
        displayName: "Ada",
        enrolledOn: "2026-01-01",
        status: "ACTIVE",
        withdrawnOn: null,
        completedOn: null,
      },
      {
        id: "learner-2",
        learnerCode: "L-2",
        displayName: "Bo",
        enrolledOn: "2026-01-01",
        status: "WITHDRAWN",
        withdrawnOn: "2026-01-02",
        completedOn: null,
      },
      {
        id: "learner-3",
        learnerCode: "L-3",
        displayName: "Cho",
        enrolledOn: "2026-02-01",
        status: "ACTIVE",
        withdrawnOn: null,
        completedOn: null,
      },
    ];
    const file = buildAttendanceFile({
      ...names,
      from: "2026-01-01",
      to: "2026-01-08",
      learners,
      sessions: [
        {
          sessionDate: "2026-01-08",
          cancelled: true,
          marks: [],
        },
        {
          sessionDate: "2026-01-06",
          cancelled: false,
          marks: [
            mark("learner-1", "L-1", "Ada", "PRESENT", BigInt(1)),
            mark("learner-1", "L-1", "Ada", "ABSENT", BigInt(2)),
            mark("learner-3", "L-3", "Cho", "LATE", BigInt(1)),
          ],
        },
      ],
    });
    expect(file.headings).toEqual([...ATTENDANCE_HEADINGS]);
    expect(file.filename).toBe("attendance-morning-group-english-2026-01-01-to-2026-01-08.csv");
    expect(file.dateLine).toBe("2026-01-01 to 2026-01-08");
    const rows = parseCsv(file.csv);
    expect(rows.slice(1)).toEqual([
      ["2026-01-06", "Morning group", "English", "L-1", "Ada", "Absent"],
      ["2026-01-06", "Morning group", "English", "L-3", "Cho", "Late"],
    ]);
    expect(file.csv).not.toContain("FAMILY");
    expect(file.csv).not.toContain("Present");
    expect(enrolmentCoversDate(learners[1]!, "2026-01-06")).toBe(false);
    expect(enrolmentCoversDate(learners[1]!, "2026-01-02")).toBe(true);
  });

  it("keeps an enrolled learner with no mark and a saved mark outside the enrolment dates", () => {
    const file = buildAttendanceFile({
      ...names,
      from: "2026-03-01",
      to: "2026-03-01",
      learners: [
        {
          id: "learner-1",
          learnerCode: "L-1",
          displayName: "Ada",
          enrolledOn: "2026-01-01",
          status: "ACTIVE",
          withdrawnOn: null,
          completedOn: null,
        },
        {
          id: "learner-2",
          learnerCode: "L-2",
          displayName: "Bo",
          enrolledOn: "2026-04-01",
          status: "ACTIVE",
          withdrawnOn: null,
          completedOn: null,
        },
      ],
      sessions: [
        {
          sessionDate: "2026-03-01",
          cancelled: false,
          marks: [mark("learner-2", "L-2", "Bo", "EXCUSED", BigInt(4))],
        },
      ],
    });
    expect(parseCsv(file.csv).slice(1)).toEqual([
      ["2026-03-01", "Morning group", "English", "L-1", "Ada", "Not recorded"],
      ["2026-03-01", "Morning group", "English", "L-2", "Bo", "Excused"],
    ]);
  });

  it("builds a gradebook row for every learner and assignment, including a missing mark", () => {
    const file = buildGradebookFile({
      ...names,
      groupName: "Group, A",
      learners: [
        { id: "learner-2", learnerCode: "L-2", displayName: "Bo" },
        { id: "learner-1", learnerCode: "L-1", displayName: "Ada" },
      ],
      assignments: [
        { id: "assignment-2", title: "Quiz", maxPoints: "10.00" },
        { id: "assignment-1", title: "Essay", maxPoints: "20.00" },
      ],
      marks: [
        { assignmentId: "assignment-1", learnerId: "learner-1", learnerCode: "L-1", displayName: "Ada", points: "18.50" },
        {
          assignmentId: "assignment-1",
          learnerId: "learner-9",
          learnerCode: "L-9",
          displayName: "Dee",
          points: "0.00",
        },
      ],
    });
    expect(file.headings).toEqual([...GRADEBOOK_HEADINGS]);
    expect(file.filename.startsWith("gradebook-group-a-english-")).toBe(true);
    expect(parseCsv(file.csv).slice(1)).toEqual([
      ["Group, A", "English", "Essay", "L-1", "Ada", "20.00", "18.50", "Recorded"],
      ["Group, A", "English", "Essay", "L-2", "Bo", "20.00", "", "Ungraded"],
      ["Group, A", "English", "Essay", "L-9", "Dee", "20.00", "0.00", "Recorded"],
      ["Group, A", "English", "Quiz", "L-1", "Ada", "10.00", "", "Ungraded"],
      ["Group, A", "English", "Quiz", "L-2", "Bo", "10.00", "", "Ungraded"],
      ["Group, A", "English", "Quiz", "L-9", "Dee", "10.00", "", "Ungraded"],
    ]);
    const essay = file.csv.split("\r\n")[1] ?? "";
    expect(essay).toContain('"Group, A"');
    expect(essay).toContain(",20.00,18.50,Recorded");
  });

  it("refuses an attendance range that is missing, backwards, or longer than a year", () => {
    expect(attendanceWindow(null, "2026-01-02").ok).toBe(false);
    expect(attendanceWindow("2026-02-01", "2026-01-01")).toMatchObject({ code: "dates" });
    expect(attendanceWindow("2026-01-01", "2027-01-01")).toMatchObject({ ok: true });
    expect(attendanceWindow("2024-01-01", "2025-01-01")).toMatchObject({ code: "range" });
  });
});

describe("spreadsheet authorisation", () => {
  const offering = { id: OFFERING, centerId: CENTRE, active: true };

  it("lets a teacher export only an active offering they are assigned to", () => {
    const teacher = actor();
    expect(canExportSpreadsheet(teacher, offering)).toBe(true);
    expect(canExportSpreadsheet(teacher, { ...offering, id: OTHER })).toBe(false);
    expect(canExportSpreadsheet(teacher, { ...offering, active: false })).toBe(false);
    expect(canExportSpreadsheet(teacher, { ...offering, centerId: OTHER_CENTRE })).toBe(false);
    expect(spreadsheetTarget(teacher, OFFERING)).toEqual({
      ok: true,
      where: { id: OFFERING, section: { centerId: CENTRE } },
    });
    expect(spreadsheetTarget(teacher, OTHER)).toMatchObject({ ok: false, status: 403, code: "denied" });
    expect(spreadsheetOfferingLookup(teacher, OTHER)).toBeNull();
    expect(spreadsheetTarget(teacher, "not-a-uuid")).toMatchObject({ status: 404 });
  });

  it("lets a director export their own centre, including a closed subject", () => {
    const director = actor({ role: "CENTER_DIRECTOR", assignedOfferingIds: [], assignedSectionIds: [] });
    expect(canExportSpreadsheet(director, offering)).toBe(true);
    expect(canExportSpreadsheet(director, { ...offering, active: false })).toBe(true);
    expect(canExportSpreadsheet(director, { ...offering, centerId: OTHER_CENTRE })).toBe(false);
    expect(gateSpreadsheetExport(director, { ...offering, centerId: OTHER_CENTRE })).toMatchObject({
      status: 403,
      code: "denied",
    });
    expect(spreadsheetOfferingLookup(director, OTHER)).toEqual({
      id: OTHER,
      section: { centerId: CENTRE },
    });
    expect(gateSpreadsheetExport(director, null)).toMatchObject({ status: 404 });
  });

  it("rejects administrators, learners, and a switched-off account before any rows are read", () => {
    const admin = actor({ role: "ADMIN", assignedOfferingIds: [] });
    const student = actor({ role: "STUDENT", learnerId: "learner-1", assignedOfferingIds: [] });
    const switchedOff = actor({ role: "CENTER_DIRECTOR", active: false });
    expect(beginSpreadsheetExport(admin)).toMatchObject({ status: 403, code: "denied" });
    expect(beginSpreadsheetExport(student)).toMatchObject({ status: 403 });
    expect(beginSpreadsheetExport(switchedOff)).toMatchObject({ status: 403 });
    expect(beginSpreadsheetExport(null)).toMatchObject({ status: 401, code: "signin" });
    expect(spreadsheetOfferingLookup(admin, OFFERING)).toBeNull();
    expect(canExportSpreadsheet(admin, offering)).toBe(false);
    const denied = beginSpreadsheetExport(admin);
    expect(denied.ok).toBe(false);
    if (denied.ok) return;
    const response = spreadsheetFailureResponse(new Request("http://centre.local/api/spreadsheet/roster"), denied, null, null);
    expect(response.status).toBe(403);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toContain("application/json");
  });

  it("sends a page form back without a file and does not cache a successful download", async () => {
    const denied = spreadsheetTarget(actor(), OTHER);
    expect(denied.ok).toBe(false);
    if (denied.ok) return;
    const back = spreadsheetFailureResponse(
      new Request("http://centre.local/api/spreadsheet/attendance"),
      denied,
      "page",
      "attendance",
    );
    expect(back.status).toBe(303);
    expect(back.headers.get("location")).toBe("http://centre.local/spreadsheet?error=denied#attendance");
    expect(back.headers.get("cache-control")).toBe("no-store");
    const file = buildRosterFile({ ...names, learners: [{ learnerCode: "L-1", displayName: "Ada", status: "ACTIVE" }] });
    const download = spreadsheetFileResponse(file);
    expect(download.status).toBe(200);
    expect(download.headers.get("cache-control")).toBe("no-store");
    expect(download.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(download.headers.get("content-disposition")).toBe(`attachment; filename="${file.filename}"`);
    const bytes = new Uint8Array(await download.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes)).toBe(file.csv);
  });
});

describe("print paths", () => {
  it("drops the signed-in frame on spreadsheet paper copies and keeps it on the tools page", () => {
    expect(isPlainPrintPath("/spreadsheet/print/roster")).toBe(true);
    expect(isPlainPrintPath("/spreadsheet/print/attendance/")).toBe(true);
    expect(isPlainPrintPath("/spreadsheet/print/gradebook")).toBe(true);
    expect(isPlainPrintPath("/handoff/report-1/print")).toBe(true);
    expect(isPlainPrintPath("/spreadsheet")).toBe(false);
    expect(isPlainPrintPath("/export")).toBe(false);
  });
});

function mark(
  learnerId: string,
  learnerCode: string,
  displayName: string,
  status: string,
  receiptOrder: bigint,
) {
  return {
    learnerId,
    learnerCode,
    displayName,
    status,
    receiptOrder,
    syncedAt: new Date("2026-01-06T00:00:00.000Z"),
    createdAt: new Date("2026-01-06T00:00:00.000Z"),
    clientEventId: `event-${receiptOrder.toString()}`,
  };
}
