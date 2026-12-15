import { describe, expect, it } from "vitest";
import type { Actor } from "@/lib/auth/permissions";
import { canImportAttendance, canImportRoster } from "@/lib/spreadsheet/access";
import { ATTENDANCE_HEADINGS, ROSTER_HEADINGS } from "@/lib/spreadsheet/build";
import { toCsv } from "@/lib/spreadsheet/csv";
import { applyAttendanceRows, applyRosterRows, importEventId, ImportAbort } from "@/lib/spreadsheet/import-apply";
import { classifyGradeImport, planAttendanceImport, planRosterImport } from "@/lib/spreadsheet/import-plan";
import { commitSpreadsheetImport, previewSpreadsheetImport } from "@/lib/spreadsheet/import-db";
import { displayCell, parseCsv, readImportTable } from "@/lib/spreadsheet/parse-csv";

const CENTRE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OFFERING = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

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

const group = { sectionId: "section-1", name: "Morning", subjects: ["English"] };
const learner = {
  learnerId: "learner-1",
  learnerCode: "L-1",
  displayName: "Ada",
  enrollments: [] as { sectionId: string; status: string }[],
};

describe("csv parsing", () => {
  it("reads quotes, commas, newlines, and a byte-order mark", () => {
    const parsed = parseCsv('\uFEFF"learner_code","display_name"\r\n"L-1","Nyein, ""So"""\r\n"L-2","Line\nTwo"\r\n');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.rows).toEqual([
      ["learner_code", "display_name"],
      ["L-1", 'Nyein, "So"'],
      ["L-2", "Line\nTwo"],
    ]);
  });

  it("rejects the wrong headings and keeps formula text as text", () => {
    expect(displayCell("=Ada")).toBe("'=Ada");
    expect(displayCell("+Ada")).toBe("'+Ada");
    expect(displayCell("@Ada")).toBe("'@Ada");
    const wrong = readImportTable("name,code\nAda,L-1\n", ROSTER_HEADINGS);
    expect(wrong.ok).toBe(false);
    const missing = readImportTable(toCsv(ROSTER_HEADINGS, [["L-1", "", "Morning", "Active", "English"]]), ROSTER_HEADINGS);
    expect(missing.ok).toBe(true);
  });

  it("rejects too many rows", () => {
    const body = Array.from({ length: 401 }, () => ["L-1", "Ada", "Morning", "Active", "English"]);
    const result = readImportTable(toCsv(ROSTER_HEADINGS, body), ROSTER_HEADINGS);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toContain("400");
  });
});

describe("roster plan", () => {
  it("enrols a known learner and does not create an unknown code or change a name", () => {
    const csv = toCsv(ROSTER_HEADINGS, [
      ["L-1", "Ada", "Morning", "Active", "English"],
      ["L-9", "Nobody", "Morning", "Active", "English"],
      ["L-2", "Other name", "Morning", "Active", "English"],
      ["L-1", "Ada", "Morning", "Active", "English"],
    ]);
    const plan = planRosterImport(
      csv,
      [group],
      [learner, { ...learner, learnerId: "learner-2", learnerCode: "L-2", displayName: "Bo" }],
    );
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.plan.creates).toEqual([
      expect.objectContaining({ action: "enrol", learnerId: "learner-1", sectionId: "section-1" }),
    ]);
    expect(plan.plan.rows.map((item) => item.outcome)).toEqual(["create", "invalid", "conflict", "duplicate"]);
    expect(plan.plan.rows[1]?.message).toContain("not created");
    expect(plan.plan.rows[2]?.message).toContain("display name");
  });

  it("does not match a learner who is not in this centre's list", () => {
    const csv = toCsv(ROSTER_HEADINGS, [["L-1", "Ada", "Morning", "Active", "English"]]);
    const plan = planRosterImport(csv, [group], []);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.plan.creates).toEqual([]);
    expect(plan.plan.rows[0]?.outcome).toBe("invalid");
  });

  it("leaves an existing enrolment as a duplicate and refuses a guessed completion", () => {
    const csv = toCsv(ROSTER_HEADINGS, [
      ["L-1", "Ada", "Morning", "Active", "English"],
      ["L-3", "Cho", "Morning", "Completed", "English"],
    ]);
    const plan = planRosterImport(
      csv,
      [group],
      [
        { ...learner, enrollments: [{ sectionId: "section-1", status: "ACTIVE" }] },
        { ...learner, learnerId: "learner-3", learnerCode: "L-3", displayName: "Cho" },
      ],
    );
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.plan.rows[0]?.outcome).toBe("duplicate");
    expect(plan.plan.rows[1]?.message).toContain("Completed");
    expect(plan.plan.creates).toEqual([]);
  });
});

describe("attendance plan", () => {
  const sessions = [
    { id: "session-1", sessionDate: "2026-03-02", cancelled: false },
    { id: "session-2", sessionDate: "2026-03-03", cancelled: false },
    { id: "session-3", sessionDate: "2026-03-03", cancelled: false },
  ];
  const people = [{ learnerId: "learner-1", learnerCode: "L-1", displayName: "Ada" }];

  function sheet(rows: string[][]) {
    return toCsv(ATTENDANCE_HEADINGS, rows);
  }

  it("saves one new mark and does not repeat a duplicate row", () => {
    const plan = planAttendanceImport(
      sheet([
        ["2026-03-02", "Morning", "English", "L-1", "Ada", "Present"],
        ["2026-03-02", "Morning", "English", "L-1", "Ada", "Present"],
      ]),
      { groupName: "Morning", subjectTitle: "English" },
      sessions,
      people,
      [],
    );
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.plan.creates).toHaveLength(1);
    expect(plan.plan.rows.map((item) => item.outcome)).toEqual(["create", "duplicate"]);
  });

  it("does not save either row when the file disagrees, and does not replace a saved mark", () => {
    const disagree = planAttendanceImport(
      sheet([
        ["2026-03-02", "Morning", "English", "L-1", "Ada", "Present"],
        ["2026-03-02", "Morning", "English", "L-1", "Ada", "Absent"],
      ]),
      { groupName: "Morning", subjectTitle: "English" },
      sessions,
      people,
      [],
    );
    expect(disagree.ok).toBe(true);
    if (!disagree.ok) return;
    expect(disagree.plan.creates).toEqual([]);
    expect(disagree.plan.rows.every((item) => item.outcome === "conflict")).toBe(true);

    const existing = planAttendanceImport(
      sheet([["2026-03-02", "Morning", "English", "L-1", "Ada", "Absent"]]),
      { groupName: "Morning", subjectTitle: "English" },
      sessions,
      people,
      [{ sessionId: "session-1", learnerId: "learner-1", status: "PRESENT" }],
    );
    expect(existing.ok).toBe(true);
    if (!existing.ok) return;
    expect(existing.plan.creates).toEqual([]);
    expect(existing.plan.rows[0]?.outcome).toBe("conflict");
    expect(existing.plan.rows[0]?.message).toContain("earlier mark stays");
  });

  it("rejects an ambiguous date, an unknown status, and a blank mark", () => {
    const plan = planAttendanceImport(
      sheet([
        ["2026-03-03", "Morning", "English", "L-1", "Ada", "Present"],
        ["2026-03-02", "Morning", "English", "L-1", "Ada", "Holiday"],
        ["2026-03-02", "Morning", "English", "L-1", "Ada", "Not recorded"],
      ]),
      { groupName: "Morning", subjectTitle: "English" },
      sessions,
      people,
      [],
    );
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.plan.rows.map((item) => item.outcome)).toEqual(["invalid", "invalid", "skip"]);
    expect(plan.plan.creates).toEqual([]);
  });
});

describe("grades stay on the gradebook", () => {
  it("classifies a different mark as a conflict and does not treat that as a safe write", () => {
    expect(classifyGradeImport({ existingPoints: null, incomingPoints: "18.50", openConflict: false })).toBe("create");
    expect(classifyGradeImport({ existingPoints: "18.50", incomingPoints: "18.50", openConflict: false })).toBe("duplicate");
    expect(classifyGradeImport({ existingPoints: "18.50", incomingPoints: "10.00", openConflict: false })).toBe("conflict");
    expect(classifyGradeImport({ existingPoints: "18.50", incomingPoints: "18.50", openConflict: true })).toBe("conflict");
    expect(classifyGradeImport({ existingPoints: null, incomingPoints: null, openConflict: false })).toBe("invalid");
  });
});

describe("import permission and confirmation", () => {
  it("limits roster import to the director and attendance import to the assigned subject", () => {
    const teacher = actor();
    const director = actor({ role: "CENTER_DIRECTOR", assignedOfferingIds: [] });
    const admin = actor({ role: "ADMIN", assignedOfferingIds: [] });
    expect(canImportRoster(teacher)).toBe(false);
    expect(canImportRoster(director)).toBe(true);
    expect(canImportRoster(admin)).toBe(false);
    const offering = { id: OFFERING, centerId: CENTRE, active: true };
    expect(canImportAttendance(teacher, offering)).toBe(true);
    expect(canImportAttendance(teacher, { ...offering, id: OTHER })).toBe(false);
    expect(canImportAttendance(director, { ...offering, centerId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" })).toBe(false);
    expect(canImportAttendance(admin, offering)).toBe(false);
  });

  it("does not write during preview or without confirmation", async () => {
    const preview = await previewSpreadsheetImport(null, { kind: "roster", offeringId: "", csv: "learner_code\n" });
    expect(preview).toMatchObject({ ok: false, status: 401 });
    const commit = await commitSpreadsheetImport(actor(), {
      kind: "attendance",
      offeringId: OFFERING,
      csv: "attendance",
      confirm: "",
    });
    expect(commit).toMatchObject({ ok: false, status: 400 });
    if (commit.ok) return;
    expect(commit.message).toContain("Nothing was saved");
    const grades = await commitSpreadsheetImport(actor(), {
      kind: "gradebook",
      offeringId: OFFERING,
      csv: "marks",
      confirm: "yes",
    });
    expect(grades).toMatchObject({ ok: false, status: 403 });
    const roster = await commitSpreadsheetImport(actor(), {
      kind: "roster",
      offeringId: "",
      csv: "roster",
      confirm: "yes",
    });
    expect(roster).toMatchObject({ ok: false, status: 403 });
  });
});

describe("import writes", () => {
  it("rolls the roster back when a later row no longer matches", async () => {
    const calls: string[] = [];
    const write = {
      learner: async (learnerId: string) => {
        if (learnerId === "learner-2") return { centerId: CENTRE, displayName: "Changed" };
        return { centerId: CENTRE, displayName: "Ada" };
      },
      enrollment: async () => null,
      createEnrollment: async () => {
        calls.push("create");
      },
      activateEnrollment: async () => {
        calls.push("activate");
      },
      withdrawEnrollment: async () => {
        calls.push("withdraw");
      },
    };
    const rows = [
      { line: 2, action: "enrol" as const, sectionId: "section-1", learnerId: "learner-1", expectedStatus: null, displayName: "Ada" },
      { line: 3, action: "enrol" as const, sectionId: "section-1", learnerId: "learner-2", expectedStatus: null, displayName: "Bo" },
    ];
    await expect(applyRosterRows(rows, write, CENTRE, new Date("2026-03-01T00:00:00.000Z"))).rejects.toBeInstanceOf(ImportAbort);
    expect(calls).toEqual(["create"]);
  });

  it("inserts attendance only when no mark exists, and inserts nothing if one does", async () => {
    const inserted: string[] = [];
    const empty = {
      latestStatus: async () => null,
      ensureDevice: async () => "device-1",
      insertMarks: async (marks: { clientEventId: string }[]) => {
        inserted.push(...marks.map((mark) => mark.clientEventId));
      },
    };
    const creates = [{ line: 2, sessionId: "session-1", learnerId: "learner-1", status: "PRESENT" as const }];
    expect(await applyAttendanceRows(creates, empty, { id: "teacher-1", centerId: CENTRE }, new Date())).toBe(1);
    expect(inserted).toEqual([importEventId("session-1", "learner-1")]);
    expect(importEventId("session-1", "learner-1")).toBe(importEventId("session-1", "learner-1"));

    const blocked = {
      ...empty,
      latestStatus: async () => "ABSENT",
      insertMarks: async () => {
        throw new Error("insert should not run");
      },
    };
    await expect(
      applyAttendanceRows(creates, blocked, { id: "teacher-1", centerId: CENTRE }, new Date()),
    ).rejects.toBeInstanceOf(ImportAbort);
  });
});
