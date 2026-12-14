// Turns the CSV the download already built into labels for the screen.
// It does not count learners again. A hidden cell stays hidden, and a
// percent is copied as the file wrote it.

import type { ExportRow } from "./csv";

export const AGE_GROUP_ORDER = [
  "UNDER_6",
  "AGE_6_8",
  "AGE_9_11",
  "AGE_12_14",
  "AGE_15_17",
  "AGE_18_24",
  "AGE_25_PLUS",
] as const;

export const GENDER_GROUP_ORDER = ["FEMALE", "MALE", "NONBINARY", "PREFER_NOT_TO_SAY", "NOT_RECORDED"] as const;

const GROUP_LABELS: Record<string, string> = {
  UNDER_6: "Under 6",
  AGE_6_8: "6 to 8",
  AGE_9_11: "9 to 11",
  AGE_12_14: "12 to 14",
  AGE_15_17: "15 to 17",
  AGE_18_24: "18 to 24",
  AGE_25_PLUS: "25 and over",
  FEMALE: "Female",
  MALE: "Male",
  NONBINARY: "Non-binary",
  PREFER_NOT_TO_SAY: "Prefer not to say",
  NOT_RECORDED: "Not recorded",
};

/// Short lines taken from the export calculation, so the screen and the file
/// describe the same rules. They are not a second formula.
export const MEASURE_LINES = {
  registeredLearners:
    "Distinct people whose enrollment overlaps the period. A person in two classes counts once. A completed enrollment with no completion date is left out.",
  attendanceLearners: "Learners with at least one eligible class in the period. An eligible class can still be unmarked.",
  attendanceRate:
    "Present or Late marks, divided by marks that have a status (Present, Late, Absent, or Excused). Unmarked classes are in neither number. Hidden when a learner group behind the rate is below the minimum, including 0% and 100%.",
  attendanceCoverage:
    "Marks with a status, divided by every eligible learner-session, including unmarked ones. Hidden when the attendance rate is hidden, and when the recorded group or the unmarked group is below the minimum.",
  retentionRate:
    "Learners still enrolled on the last day, divided by learners already enrolled on the first day. Hidden unless both the retained group and the group that left are at least the minimum. A missing completion date is written as “Completion date missing” instead of a rate.",
  assignmentRate:
    "Completed assignments divided by assignments due in the period. Paper and in-class exams count when the grade is settled. Digital work counts when the file is stored. Work that is both needs both. An assignment with no due date is left out. Hidden unless the learner group, the completers, and the learners with unfinished work are all at least the minimum.",
  retentionCohort: "People already enrolled on the first day of the period.",
  retainedLearners: "People from that group who are still enrolled on the last day.",
  attendanceConfirmed: "Learner-sessions marked Present or Late.",
  attendanceEligible:
    "When a number is shown, it is the learner-sessions with a recorded status. That is the attendance rate’s denominator, not every class that could have been marked.",
  assignmentLearners: "Learners with at least one assignment due in the period.",
  assignmentCompleted: "Assignments counted as complete under the completion rules above.",
  assignmentExpected: "Assignments due in the period, after the due time has passed, for someone enrolled that day.",
} as const;

export type ReportLine = {
  metric: string;
  label: string;
  /// The cell as the CSV stored it, such as "12", "83.3%", or "<5".
  source: string;
  /// The words on screen. Only a hidden count is rewritten.
  shown: string;
  measures: string;
};

export type ReportGroupLine = {
  code: string;
  label: string;
  source: string | null;
  shown: string;
};

export type GrantReportView = {
  centerName: string;
  periodStart: string;
  periodEnd: string;
  asOf: string;
  suppressionMin: number;
  limitation: string;
  mode: string;
  modeLabel: string;
  reportId: string;
  summary: [string, string];
  keyFigures: ReportLine[];
  counts: ReportLine[];
  ageRows: ReportGroupLine[];
  genderRows: ReportGroupLine[];
  ageTotal: ReportLine;
};

const KEY_FIGURES: Array<{ metric: string; label: string; measures: string }> = [
  { metric: "registered_learners", label: "Registered learners", measures: MEASURE_LINES.registeredLearners },
  { metric: "attendance_learners", label: "Learners with attendance records", measures: MEASURE_LINES.attendanceLearners },
  { metric: "attendance_rate", label: "Attendance rate", measures: MEASURE_LINES.attendanceRate },
  { metric: "attendance_coverage", label: "Attendance coverage", measures: MEASURE_LINES.attendanceCoverage },
  { metric: "retention_rate", label: "Retention rate", measures: MEASURE_LINES.retentionRate },
  { metric: "assignment_rate", label: "Assignment completion rate", measures: MEASURE_LINES.assignmentRate },
];

const COUNT_FIGURES: Array<{ metric: string; label: string; measures: string }> = [
  { metric: "retention_cohort", label: "Learners in the retention group", measures: MEASURE_LINES.retentionCohort },
  { metric: "retained_learners", label: "Learners retained", measures: MEASURE_LINES.retainedLearners },
  { metric: "attendance_confirmed", label: "Attendance confirmed", measures: MEASURE_LINES.attendanceConfirmed },
  { metric: "attendance_eligible", label: "Attendance eligible", measures: MEASURE_LINES.attendanceEligible },
  { metric: "assignment_learners", label: "Learners with assignments", measures: MEASURE_LINES.assignmentLearners },
  { metric: "assignment_completed", label: "Assignments completed", measures: MEASURE_LINES.assignmentCompleted },
  { metric: "assignment_expected", label: "Assignments expected", measures: MEASURE_LINES.assignmentExpected },
];

export function groupLabel(code: string): string {
  return GROUP_LABELS[code] ?? code;
}

export function displayFigure(value: string, min: number): string {
  if (value === `<${min}`) return `Hidden (fewer than ${min})`;
  return value;
}

export function reportViewFromCsv(csv: string): GrantReportView {
  return reportViewFromRows(parseGrantExportCsv(csv));
}

export function reportViewFromRows(rows: readonly ExportRow[]): GrantReportView {
  const report = rowMap(rows, "report");
  const counts = rowMap(rows, "count");
  const min = Number(report.get("suppression_min"));
  if (!Number.isInteger(min) || min < 2) throw new Error("The export threshold could not be read.");
  const centerName = required(report, "center_name");
  const periodStart = required(report, "period_start");
  const periodEnd = required(report, "period_end");
  const asOf = required(report, "as_of");
  const registered = line(counts, "registered_learners", "Registered learners", MEASURE_LINES.registeredLearners, min);
  const attendanceLearners = line(counts, "attendance_learners", "Learners with attendance records", MEASURE_LINES.attendanceLearners, min);
  const mode = required(report, "mode");
  const summary: [string, string] = [
    `Registered learners: ${registered.shown}. Learners with attendance records: ${attendanceLearners.shown}.`,
    `Counts below ${min} are hidden. This summary does not include learner names or learner IDs.`,
  ];
  return {
    centerName,
    periodStart,
    periodEnd,
    asOf,
    suppressionMin: min,
    limitation: required(report, "limitation"),
    mode,
    modeLabel: mode === "aggregate" ? "Aggregate" : mode === "pseudonymized" ? "Pseudonymized" : mode,
    reportId: required(report, "report_id"),
    summary,
    keyFigures: KEY_FIGURES.map((item) => line(counts, item.metric, item.label, item.measures, min)),
    counts: COUNT_FIGURES.map((item) => line(counts, item.metric, item.label, item.measures, min)),
    ageRows: groupLines(rows, "ageBand", AGE_GROUP_ORDER, min),
    genderRows: groupLines(rows, "gender", GENDER_GROUP_ORDER, min),
    ageTotal: registered,
  };
}

/// Reads the CSV text the download sends. Quoted commas stay inside one cell.
export function parseGrantExportCsv(csv: string): ExportRow[] {
  const table = parseCsv(csv.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\n$/, ""));
  const header = table[0];
  if (!header || header.join(",") !== "record_type,metric,group,value") {
    throw new Error("This file is not a grant export.");
  }
  return table.slice(1).flatMap((cells) => {
    if (cells.length === 1 && cells[0] === "") return [];
    return [
      {
        record: cells[0] ?? "",
        metric: cells[1] ?? "",
        group: cells[2] ?? "",
        value: cells[3] ?? "",
      },
    ];
  });
}

function line(counts: Map<string, string>, metric: string, label: string, measures: string, min: number): ReportLine {
  const source = counts.get(metric);
  if (source === undefined) throw new Error("The export is missing a count.");
  return { metric, label, source, shown: displayFigure(source, min), measures };
}

function groupLines(
  rows: readonly ExportRow[],
  metric: string,
  order: readonly string[],
  min: number,
): ReportGroupLine[] {
  const found = new Map<string, string>();
  for (const row of rows) {
    if (row.record === "breakdown" && row.metric === metric) found.set(row.group, row.value);
  }
  const known = new Set<string>(order);
  const extra = [...found.keys()].filter((code) => !known.has(code)).sort((a, b) => a.localeCompare(b));
  return [...order, ...extra].map((code) => {
    const source = found.get(code) ?? null;
    return {
      code,
      label: groupLabel(code),
      source,
      shown: source === null ? "Not in this file" : displayFigure(source, min),
    };
  });
}

function rowMap(rows: readonly ExportRow[], record: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of rows) {
    if (row.record === record) map.set(row.metric, row.value);
  }
  return map;
}

function required(map: Map<string, string>, metric: string): string {
  const value = map.get(metric);
  if (!value) throw new Error("The export is missing a report field.");
  return value;
}

function parseCsv(text: string): string[][] {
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
    if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += char ?? "";
  }
  row.push(cell);
  rows.push(row);
  return rows;
}
