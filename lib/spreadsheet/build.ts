// Turns already-authorised rows into a spreadsheet and a print table.
// The two stay on the same cells so the paper copy cannot disagree with the file.
// Private fields are not parameters here. A progress note, an absence reason,
// a phone number, or a risk flag cannot be added without changing this shape.

import { compareAttendanceOrder, isAttendanceStatus, statusLabel } from "../lms/attendance";
import { addCalendarDays, formatCivilDate, parseIsoDate } from "../lms/timetable";
import type { SpreadsheetFailure } from "./access";
import { spreadsheetFilename, toCsv } from "./csv";

export const ROSTER_HEADINGS = ["learner_code", "display_name", "group", "enrolment_status", "course"] as const;
export const ATTENDANCE_HEADINGS = [
  "session_date",
  "group",
  "subject",
  "learner_code",
  "display_name",
  "attendance_status",
] as const;
export const GRADEBOOK_HEADINGS = [
  "group",
  "subject",
  "assignment_title",
  "learner_code",
  "display_name",
  "maximum_marks",
  "recorded_marks",
  "mark_status",
] as const;

export const ROSTER_PRINT_HEADINGS = ["Learner code", "Display name", "Group", "Enrolment status", "Course"] as const;
export const ATTENDANCE_PRINT_HEADINGS = [
  "Session date",
  "Group",
  "Subject",
  "Learner code",
  "Display name",
  "Attendance",
] as const;
export const GRADEBOOK_PRINT_HEADINGS = [
  "Group",
  "Subject",
  "Assignment",
  "Learner code",
  "Display name",
  "Maximum marks",
  "Recorded marks",
  "Mark status",
] as const;

/// One year, inclusive. A longer file is slow to open on a cheap phone and
/// expensive to download on a weak connection. The caller has to narrow the dates.
export const MAX_ATTENDANCE_DAYS = 366;

export const ROSTER_SCOPE =
  "Every enrolment in this group is included, including withdrawn and completed. The course is the subject you selected. Other subjects, addresses, birth dates, phone numbers, risk flags, and notes are not included.";

export const ATTENDANCE_SCOPE =
  "Classes for this subject between these dates, using the centre clock. Cancelled classes appear only when a mark was already saved. Learners are those whose enrolment covers that date, plus anyone with a saved mark. A withdrawn or completed enrolment with no stored end date stays in the list. No mark is shown as Not recorded. Only the latest mark is used. Absence reasons and staff comments are not included.";

export const GRADEBOOK_SCOPE =
  "Every enrolment is listed for every assignment in this subject. A saved mark for someone who is no longer enrolled is still listed. An empty mark is Ungraded. Academic comments are not included.";

export type SpreadsheetKind = "roster" | "attendance" | "gradebook";

export type SpreadsheetFile = {
  filename: string;
  csv: string;
  title: string;
  centerName: string;
  groupName: string;
  subjectTitle: string;
  preparedOn: string;
  dateLine: string | null;
  scope: string;
  headings: readonly string[];
  printHeadings: readonly string[];
  rows: readonly (readonly string[])[];
};

export type RosterLearner = {
  learnerCode: string;
  displayName: string;
  status: string;
};

export type AttendanceLearner = {
  id: string;
  learnerCode: string;
  displayName: string;
  enrolledOn: string;
  status: string;
  withdrawnOn: string | null;
  completedOn: string | null;
};

export type AttendanceMark = {
  learnerId: string;
  learnerCode: string;
  displayName: string;
  status: string;
  receiptOrder: bigint | null;
  syncedAt: Date;
  createdAt: Date;
  clientEventId: string;
};

export type AttendanceSession = {
  sessionDate: string;
  cancelled: boolean;
  marks: AttendanceMark[];
};

export type GradeLearner = {
  id: string;
  learnerCode: string;
  displayName: string;
};

export type GradeAssignment = {
  id: string;
  title: string;
  maxPoints: string;
};

export type GradeMark = {
  assignmentId: string;
  learnerId: string;
  learnerCode: string;
  displayName: string;
  points: string;
};

type ScopeNames = {
  centerName: string;
  groupName: string;
  subjectTitle: string;
  madeOn: string;
};

export function attendanceWindow(
  from: string | null,
  to: string | null,
):
  | { ok: true; from: string; to: string }
  | SpreadsheetFailure {
  const start = from ? parseIsoDate(from) : null;
  const end = to ? parseIsoDate(to) : null;
  if (!start || !end) {
    return { ok: false, status: 400, message: "Choose a start date and an end date.", code: "dates" };
  }
  const fromDay = formatCivilDate(start);
  const toDay = formatCivilDate(end);
  if (fromDay > toDay) {
    return { ok: false, status: 400, message: "The end date is before the start date.", code: "dates" };
  }
  const days = inclusiveDays(fromDay, toDay);
  if (days > MAX_ATTENDANCE_DAYS) {
    return {
      ok: false,
      status: 400,
      message: "Choose a date range of one year or less.",
      code: "range",
    };
  }
  return { ok: true, from: fromDay, to: toDay };
}

export function enrolmentCoversDate(
  learner: Pick<AttendanceLearner, "enrolledOn" | "status" | "withdrawnOn" | "completedOn">,
  sessionDate: string,
): boolean {
  if (learner.enrolledOn > sessionDate) return false;
  if (learner.status === "ACTIVE") return true;
  if (learner.status === "WITHDRAWN") {
    if (!learner.withdrawnOn) return true;
    return sessionDate <= learner.withdrawnOn;
  }
  if (learner.status === "COMPLETED") {
    if (!learner.completedOn) return true;
    return sessionDate <= learner.completedOn;
  }
  return true;
}

export function buildRosterFile(input: ScopeNames & { learners: readonly RosterLearner[] }): SpreadsheetFile {
  const rows = [...input.learners]
    .sort((left, right) => left.learnerCode.localeCompare(right.learnerCode) || left.displayName.localeCompare(right.displayName))
    .map((learner) => [
      learner.learnerCode,
      learner.displayName,
      input.groupName,
      enrolmentStatusLabel(learner.status),
      input.subjectTitle,
    ]);
  return finish("roster", "Learner roster", ROSTER_SCOPE, null, ROSTER_HEADINGS, ROSTER_PRINT_HEADINGS, rows, input);
}

export function buildAttendanceFile(
  input: ScopeNames & {
    from: string;
    to: string;
    learners: readonly AttendanceLearner[];
    sessions: readonly AttendanceSession[];
  },
): SpreadsheetFile {
  const rows: string[][] = [];
  const sessions = [...input.sessions].sort((left, right) => left.sessionDate.localeCompare(right.sessionDate));
  for (const session of sessions) {
    const latest = latestMarks(session.marks);
    if (session.cancelled && latest.size === 0) continue;
    const people = new Map<string, { learnerCode: string; displayName: string }>();
    for (const learner of input.learners) {
      if (enrolmentCoversDate(learner, session.sessionDate)) {
        people.set(learner.id, learner);
      }
    }
    for (const [learnerId, mark] of latest) {
      if (!people.has(learnerId)) {
        people.set(learnerId, { learnerCode: mark.learnerCode, displayName: mark.displayName });
      }
    }
    const ordered = [...people.entries()].sort((left, right) => {
      const byCode = left[1].learnerCode.localeCompare(right[1].learnerCode);
      if (byCode !== 0) return byCode;
      return left[1].displayName.localeCompare(right[1].displayName);
    });
    for (const [learnerId, person] of ordered) {
      const mark = latest.get(learnerId);
      const status = mark && isAttendanceStatus(mark.status) ? statusLabel(mark.status) : "Not recorded";
      rows.push([
        session.sessionDate,
        input.groupName,
        input.subjectTitle,
        person.learnerCode,
        person.displayName,
        status,
      ]);
    }
  }
  return finish(
    "attendance",
    "Attendance sheet",
    ATTENDANCE_SCOPE,
    `${input.from} to ${input.to}`,
    ATTENDANCE_HEADINGS,
    ATTENDANCE_PRINT_HEADINGS,
    rows,
    input,
  );
}

export function buildGradebookFile(
  input: ScopeNames & {
    learners: readonly GradeLearner[];
    assignments: readonly GradeAssignment[];
    marks: readonly GradeMark[];
  },
): SpreadsheetFile {
  const people = new Map<string, { learnerCode: string; displayName: string }>();
  for (const learner of input.learners) people.set(learner.id, learner);
  for (const mark of input.marks) {
    if (!people.has(mark.learnerId)) {
      people.set(mark.learnerId, { learnerCode: mark.learnerCode, displayName: mark.displayName });
    }
  }
  const learners = [...people.entries()].sort((left, right) => {
    const byCode = left[1].learnerCode.localeCompare(right[1].learnerCode);
    if (byCode !== 0) return byCode;
    return left[1].displayName.localeCompare(right[1].displayName);
  });
  const assignments = [...input.assignments].sort(
    (left, right) => left.title.localeCompare(right.title) || left.id.localeCompare(right.id),
  );
  const byCell = new Map<string, string>();
  for (const mark of input.marks) byCell.set(`${mark.assignmentId}:${mark.learnerId}`, mark.points);
  const rows: string[][] = [];
  for (const assignment of assignments) {
    for (const [learnerId, person] of learners) {
      const points = byCell.get(`${assignment.id}:${learnerId}`);
      const recorded = points === undefined ? "" : points;
      rows.push([
        input.groupName,
        input.subjectTitle,
        assignment.title,
        person.learnerCode,
        person.displayName,
        assignment.maxPoints,
        recorded,
        recorded === "" ? "Ungraded" : "Recorded",
      ]);
    }
  }
  return finish("gradebook", "Gradebook", GRADEBOOK_SCOPE, null, GRADEBOOK_HEADINGS, GRADEBOOK_PRINT_HEADINGS, rows, input);
}

export function enrolmentStatusLabel(status: string): string {
  switch (status) {
    case "ACTIVE":
      return "Active";
    case "WITHDRAWN":
      return "Withdrawn";
    case "COMPLETED":
      return "Completed";
    default:
      return "Unknown";
  }
}

function finish(
  kind: SpreadsheetKind,
  title: string,
  scope: string,
  dateLine: string | null,
  headings: readonly string[],
  printHeadings: readonly string[],
  rows: readonly (readonly string[])[],
  names: ScopeNames,
): SpreadsheetFile {
  const [from, to] = dateLine?.split(" to ") ?? [];
  return {
    filename: spreadsheetFilename({
      kind,
      groupName: names.groupName,
      subjectTitle: names.subjectTitle,
      madeOn: names.madeOn,
      ...(kind === "attendance" && from && to ? { from, to } : {}),
    }),
    csv: toCsv(headings, rows),
    title,
    centerName: names.centerName,
    groupName: names.groupName,
    subjectTitle: names.subjectTitle,
    preparedOn: names.madeOn,
    dateLine,
    scope,
    headings,
    printHeadings,
    rows,
  };
}

function latestMarks(marks: readonly AttendanceMark[]): Map<string, AttendanceMark> {
  const latest = new Map<string, AttendanceMark>();
  const ordered = [...marks].sort(compareAttendanceOrder);
  for (const mark of ordered) latest.set(mark.learnerId, mark);
  return latest;
}

function inclusiveDays(from: string, to: string): number {
  let cursor = parseIsoDate(from);
  const end = parseIsoDate(to);
  if (!cursor || !end) return MAX_ATTENDANCE_DAYS + 1;
  let count = 1;
  while (formatCivilDate(cursor) < formatCivilDate(end)) {
    cursor = addCalendarDays(cursor, 1);
    count += 1;
    if (count > MAX_ATTENDANCE_DAYS + 1) return count;
  }
  return count;
}
