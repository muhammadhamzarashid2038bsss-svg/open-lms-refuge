// Decides what a CSV would do. Nothing here writes. A name is never the key:
// a learner code is matched only inside the centre that was already loaded.
// A different display name is a conflict, and the profile is left as it is.
// A grade file is not planned for writing. Marks belong to the gradebook,
// which keeps a version vector for offline phones.

import type { AttendanceStatusName } from "../lms/attendance";
import { ATTENDANCE_HEADINGS, ROSTER_HEADINGS } from "./build";
import { GRADEBOOK_IMPORT_BLOCK } from "./import-messages";
import { displayCell, readImportTable } from "./parse-csv";

export { GRADEBOOK_IMPORT_BLOCK };

export type RowOutcome = "create" | "duplicate" | "conflict" | "invalid" | "skip";

export type PlannedRow = {
  line: number;
  outcome: RowOutcome;
  message: string;
  learnerCode: string;
  detail: string;
};

export type RosterCreate = {
  line: number;
  action: "enrol" | "withdraw";
  sectionId: string;
  learnerId: string;
  expectedStatus: string | null;
  displayName: string;
};

export type AttendanceCreate = {
  line: number;
  sessionId: string;
  learnerId: string;
  status: AttendanceStatusName;
};

export type RosterPlan = {
  kind: "roster";
  rows: PlannedRow[];
  creates: RosterCreate[];
};

export type AttendancePlan = {
  kind: "attendance";
  rows: PlannedRow[];
  creates: AttendanceCreate[];
};

export type RosterGroup = {
  sectionId: string;
  name: string;
  subjects: string[];
};

export type RosterLearner = {
  learnerId: string;
  learnerCode: string;
  displayName: string;
  enrollments: { sectionId: string; status: string }[];
};

export type AttendanceSessionFact = {
  id: string;
  sessionDate: string;
  cancelled: boolean;
};

export type AttendanceLearnerFact = {
  learnerId: string;
  learnerCode: string;
  displayName: string;
};

export type AttendanceMarkFact = {
  sessionId: string;
  learnerId: string;
  status: string;
};

const ENROLMENT = new Map<string, "ACTIVE" | "WITHDRAWN" | "COMPLETED">([
  ["Active", "ACTIVE"],
  ["Withdrawn", "WITHDRAWN"],
  ["Completed", "COMPLETED"],
]);

const ATTENDANCE = new Map<string, AttendanceStatusName | "NONE">([
  ["Present", "PRESENT"],
  ["Absent", "ABSENT"],
  ["Late", "LATE"],
  ["Excused", "EXCUSED"],
  ["Not recorded", "NONE"],
]);

export function planRosterImport(
  text: string,
  groups: readonly RosterGroup[],
  learners: readonly RosterLearner[],
): { ok: true; plan: RosterPlan } | { ok: false; message: string } {
  const table = readImportTable(text, ROSTER_HEADINGS);
  if (!table.ok) return table;
  const groupsByName = groupIndex(groups);
  const learnersByCode = new Map(learners.map((learner) => [learner.learnerCode, learner]));
  const seen = new Set<string>();
  const rows: PlannedRow[] = [];
  const creates: RosterCreate[] = [];
  for (const record of table.rows) {
    const learnerCode = record.cells.learner_code ?? "";
    const displayName = record.cells.display_name ?? "";
    const groupName = record.cells.group ?? "";
    const statusLabel = record.cells.enrolment_status ?? "";
    const course = record.cells.course ?? "";
    const shown = displayCell(learnerCode);
    const key = `${learnerCode}\n${groupName}`;
    if (!learnerCode || !displayName || !groupName || !statusLabel || !course) {
      rows.push(row(record.line, "invalid", "A required value is missing.", shown, groupName));
      continue;
    }
    if (seen.has(key)) {
      rows.push(row(record.line, "duplicate", "This learner and group are already on an earlier row.", shown, groupName));
      continue;
    }
    seen.add(key);
    const status = ENROLMENT.get(statusLabel);
    if (!status) {
      rows.push(row(record.line, "invalid", "Enrolment status must be Active, Withdrawn, or Completed.", shown, groupName));
      continue;
    }
    if (status === "COMPLETED") {
      rows.push(
        row(
          record.line,
          "invalid",
          "Completed is not imported. The completion date would be guessed.",
          shown,
          groupName,
        ),
      );
      continue;
    }
    const matches = groupsByName.get(groupName) ?? [];
    if (matches.length === 0) {
      rows.push(row(record.line, "invalid", "That group was not found in this centre.", shown, groupName));
      continue;
    }
    if (matches.length > 1) {
      rows.push(row(record.line, "invalid", "More than one group has this name. Nothing was guessed.", shown, groupName));
      continue;
    }
    const group = matches[0];
    if (!group) continue;
    if (!group.subjects.includes(course)) {
      rows.push(row(record.line, "invalid", "That subject is not taught to this group.", shown, groupName));
      continue;
    }
    const learner = learnersByCode.get(learnerCode);
    if (!learner) {
      rows.push(
        row(
          record.line,
          "invalid",
          "That learner code was not found in this centre. A new account is not created from a spreadsheet.",
          shown,
          displayCell(displayName),
        ),
      );
      continue;
    }
    if (learner.displayName !== displayName) {
      rows.push(
        row(
          record.line,
          "conflict",
          "This learner code already has a different display name. The profile was not changed.",
          shown,
          displayCell(displayName),
        ),
      );
      continue;
    }
    const enrollment = learner.enrollments.find((item) => item.sectionId === group.sectionId) ?? null;
    const current = enrollment?.status ?? null;
    if (status === "ACTIVE" && current === "ACTIVE") {
      rows.push(row(record.line, "duplicate", "This learner is already in the group.", shown, groupName));
      continue;
    }
    if (status === "WITHDRAWN" && current === "WITHDRAWN") {
      rows.push(row(record.line, "duplicate", "This learner is already withdrawn.", shown, groupName));
      continue;
    }
    if (status === "WITHDRAWN" && current === null) {
      rows.push(row(record.line, "invalid", "This learner is not in the group, so they cannot be withdrawn.", shown, groupName));
      continue;
    }
    if (status === "WITHDRAWN" && current === "COMPLETED") {
      rows.push(row(record.line, "invalid", "A completed enrolment is not withdrawn from a spreadsheet.", shown, groupName));
      continue;
    }
    if (status === "ACTIVE") {
      const again = current === "WITHDRAWN" || current === "COMPLETED";
      rows.push(
        row(
          record.line,
          "create",
          again
            ? "Will enrol this learner in the group again. The display name stays as it is. Enrolment is for the whole group, not one subject."
            : "Will enrol this learner in the group. The display name stays as it is. Enrolment is for the whole group, not one subject.",
          shown,
          groupName,
        ),
      );
      creates.push({
        line: record.line,
        action: "enrol",
        sectionId: group.sectionId,
        learnerId: learner.learnerId,
        expectedStatus: current,
        displayName: learner.displayName,
      });
      continue;
    }
    rows.push(
      row(
        record.line,
        "create",
        "Will mark this learner withdrawn from the group. The display name stays as it is.",
        shown,
        groupName,
      ),
    );
    creates.push({
      line: record.line,
      action: "withdraw",
      sectionId: group.sectionId,
      learnerId: learner.learnerId,
      expectedStatus: current,
      displayName: learner.displayName,
    });
  }
  return { ok: true, plan: { kind: "roster", rows, creates } };
}

export function planAttendanceImport(
  text: string,
  scope: { groupName: string; subjectTitle: string },
  sessions: readonly AttendanceSessionFact[],
  learners: readonly AttendanceLearnerFact[],
  marks: readonly AttendanceMarkFact[],
): { ok: true; plan: AttendancePlan } | { ok: false; message: string } {
  const table = readImportTable(text, ATTENDANCE_HEADINGS);
  if (!table.ok) return table;
  const learnersByCode = new Map(learners.map((learner) => [learner.learnerCode, learner]));
  const markKey = new Map(marks.map((mark) => [`${mark.sessionId}:${mark.learnerId}`, mark.status]));
  const seen = new Map<string, { line: number; status: string }>();
  const rows: PlannedRow[] = [];
  const creates: AttendanceCreate[] = [];
  for (const record of table.rows) {
    const sessionDate = record.cells.session_date ?? "";
    const groupName = record.cells.group ?? "";
    const subject = record.cells.subject ?? "";
    const learnerCode = record.cells.learner_code ?? "";
    const displayName = record.cells.display_name ?? "";
    const statusLabel = record.cells.attendance_status ?? "";
    const shown = displayCell(learnerCode);
    if (!sessionDate || !groupName || !subject || !learnerCode || !displayName || !statusLabel) {
      rows.push(row(record.line, "invalid", "A required value is missing.", shown, sessionDate));
      continue;
    }
    if (groupName !== scope.groupName || subject !== scope.subjectTitle) {
      rows.push(row(record.line, "invalid", "This row is for a different group or subject than the one you chose.", shown, sessionDate));
      continue;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) {
      rows.push(row(record.line, "invalid", "The session date must be YYYY-MM-DD. A date was not guessed.", shown, sessionDate));
      continue;
    }
    const status = ATTENDANCE.get(statusLabel);
    if (!status) {
      rows.push(row(record.line, "invalid", "Attendance must be Present, Absent, Late, Excused, or Not recorded.", shown, sessionDate));
      continue;
    }
    const day = sessions.filter((session) => session.sessionDate === sessionDate);
    const open = day.filter((session) => !session.cancelled);
    if (open.length > 1) {
      rows.push(row(record.line, "invalid", "More than one class is on this date. Nothing was guessed.", shown, sessionDate));
      continue;
    }
    if (open.length === 0) {
      rows.push(
        row(
          record.line,
          "invalid",
          day.length > 0 ? "That class was cancelled. A mark was not invented." : "No class was found on this date for this subject.",
          shown,
          sessionDate,
        ),
      );
      continue;
    }
    const session = open[0];
    if (!session) continue;
    const learner = learnersByCode.get(learnerCode);
    if (!learner) {
      rows.push(
        row(
          record.line,
          "invalid",
          "That learner code is not an active enrolment in this group. A learner was not created.",
          shown,
          sessionDate,
        ),
      );
      continue;
    }
    if (learner.displayName !== displayName) {
      rows.push(
        row(
          record.line,
          "conflict",
          "This learner code already has a different display name. Nothing was saved for this row.",
          shown,
          sessionDate,
        ),
      );
      continue;
    }
    const pair = `${session.id}\n${learner.learnerId}`;
    const earlier = seen.get(pair);
    if (earlier) {
      if (earlier.status === statusLabel) {
        rows.push(row(record.line, "duplicate", `This learner is already listed for this date on row ${earlier.line}.`, shown, sessionDate));
      } else {
        rows.push(row(record.line, "conflict", "Two rows for this learner and date do not match. Neither row is saved.", shown, sessionDate));
        const previous = rows.find((item) => item.line === earlier.line);
        if (previous) {
          previous.outcome = "conflict";
          previous.message = "Two rows for this learner and date do not match. Neither row is saved.";
        }
        const index = creates.findIndex((item) => item.line === earlier.line);
        if (index >= 0) creates.splice(index, 1);
      }
      continue;
    }
    seen.set(pair, { line: record.line, status: statusLabel });
    if (status === "NONE") {
      rows.push(row(record.line, "skip", "Not recorded is left blank. A blank is not saved as absent.", shown, sessionDate));
      continue;
    }
    const current = markKey.get(`${session.id}:${learner.learnerId}`) ?? null;
    if (current === status) {
      rows.push(row(record.line, "duplicate", "This mark is already saved. It was not added again.", shown, sessionDate));
      continue;
    }
    if (current) {
      rows.push(
        row(
          record.line,
          "conflict",
          "A different mark is already saved. The earlier mark stays. Change it on the attendance sheet if you mean a correction.",
          shown,
          sessionDate,
        ),
      );
      continue;
    }
    rows.push(row(record.line, "create", `Will save ${statusLabel} as a new mark. The earlier history is not edited.`, shown, sessionDate));
    creates.push({ line: record.line, sessionId: session.id, learnerId: learner.learnerId, status });
  }
  return { ok: true, plan: { kind: "attendance", rows, creates } };
}

/// What a grade row would mean. This is not a write. Same points are a
/// duplicate. Different points, or an open conflict, stay untouched so the
/// version vector is not moved by a spreadsheet.
export function classifyGradeImport(input: {
  existingPoints: string | null;
  incomingPoints: string | null;
  openConflict: boolean;
}): RowOutcome {
  if (input.openConflict) return "conflict";
  if (input.incomingPoints === null) return "invalid";
  if (input.existingPoints === null) return "create";
  if (input.existingPoints === input.incomingPoints) return "duplicate";
  return "conflict";
}

export type ImportPreview = {
  kind: "roster" | "attendance";
  rows: PlannedRow[];
  counts: Record<RowOutcome, number>;
  created: number;
  rolledBack: boolean;
  message: string | null;
};

export function planCounts(rows: readonly PlannedRow[]): Record<RowOutcome, number> {
  const counts: Record<RowOutcome, number> = { create: 0, duplicate: 0, conflict: 0, invalid: 0, skip: 0 };
  for (const item of rows) counts[item.outcome] += 1;
  return counts;
}

function groupIndex(groups: readonly RosterGroup[]): Map<string, RosterGroup[]> {
  const index = new Map<string, RosterGroup[]>();
  for (const group of groups) {
    const list = index.get(group.name) ?? [];
    list.push(group);
    index.set(group.name, list);
  }
  return index;
}

function row(line: number, outcome: RowOutcome, message: string, learnerCode: string, detail: string): PlannedRow {
  return { line, outcome, message, learnerCode, detail };
}
