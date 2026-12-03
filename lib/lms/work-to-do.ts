// Pending file homework for the learner home.
// Paper marks and in-class exams are not here: the learner homework query
// only returns Digital and Both, because those are the tasks a learner sends.
// "Saved on this phone" is not a database column. The file queue on the phone
// is the only place that knows a photo is waiting for a network.

import { addCalendarDays, displayTimeZone, formatFriendlyDate, localDateOfInstant, type CivilDate } from "./timetable";

/// Three rows keep the home widget about 300px tall beside the hello banner.
export const WORK_TO_DO_LIMIT = 3;

export type WorkStatus = "todo" | "waiting" | "overdue";

export const WORK_STATUS_LABEL: Record<WorkStatus, string> = {
  todo: "To do",
  waiting: "Saved on this phone, waiting to send",
  overdue: "Overdue",
};

export type WorkSource = {
  id: string;
  title: string;
  sectionName: string;
  courseTitle: string;
  dueAt: string | null;
  submitted: boolean;
};

export type WorkRow = {
  id: string;
  title: string;
  context: string;
  dueLabel: string;
  status: WorkStatus;
};

type PhoneFile = { assignmentId: string; status: string };

function sameCivil(a: CivilDate, b: CivilDate): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

function dueMillis(dueAt: string | null): number | null {
  if (!dueAt) return null;
  const parsed = new Date(dueAt);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.getTime();
}

export function workContext(sectionName: string, courseTitle: string): string {
  const section = sectionName.trim();
  const course = courseTitle.trim();
  if (section && course && section !== course) return `${section} · ${course}`;
  return course || section;
}

/// Today and Tomorrow use the centre clock, the same zone as the sidebar.
/// A missing zone does not guess "Today", because a phone clock is often wrong.
export function relativeDueLabel(dueAt: string | null, now: Date, timeZone: string | null): string {
  const due = dueMillis(dueAt);
  if (due === null) return "No due date";
  const zone = displayTimeZone(timeZone);
  if (!zone) return "Due date unavailable";
  const dueDay = localDateOfInstant(new Date(due), zone);
  const today = localDateOfInstant(now, zone);
  if (!dueDay || !today) return "Due date unavailable";
  if (sameCivil(dueDay, today)) return "Today";
  if (sameCivil(dueDay, addCalendarDays(today, 1))) return "Tomorrow";
  return formatFriendlyDate(dueDay);
}

/// A file that is not yet "submitted" is still on this phone. Failed and
/// still-uploading files use the same waiting flag. The homework page is
/// where the more specific "Upload failed" sentence stays.
export function phoneWorkFlags(files: readonly PhoneFile[]): { waiting: Set<string>; submitted: Set<string> } {
  const waiting = new Set<string>();
  const submitted = new Set<string>();
  for (const file of files) {
    if (file.status !== "submitted") waiting.add(file.assignmentId);
    else submitted.add(file.assignmentId);
  }
  for (const id of waiting) submitted.delete(id);
  return { waiting, submitted };
}

/// Soonest due date first. No due date goes last. A file already stored on
/// the server is left out, unless this phone is holding a newer file that
/// has not been sent yet. The homework page allows that second file.
export function workToDoRows(
  items: readonly WorkSource[],
  waitingIds: ReadonlySet<string>,
  localSubmittedIds: ReadonlySet<string>,
  now: Date,
  timeZone: string | null,
): WorkRow[] {
  const drafts: { row: WorkRow; dueSort: number }[] = [];
  for (const item of items) {
    const waiting = waitingIds.has(item.id);
    const done = (item.submitted || localSubmittedIds.has(item.id)) && !waiting;
    if (done) continue;
    const due = dueMillis(item.dueAt);
    const status: WorkStatus = waiting ? "waiting" : due !== null && due < now.getTime() ? "overdue" : "todo";
    drafts.push({
      dueSort: due ?? Number.POSITIVE_INFINITY,
      row: {
        id: item.id,
        title: item.title,
        context: workContext(item.sectionName, item.courseTitle),
        dueLabel: relativeDueLabel(item.dueAt, now, timeZone),
        status,
      },
    });
  }
  drafts.sort((a, b) => a.dueSort - b.dueSort || a.row.title.localeCompare(b.row.title) || a.row.id.localeCompare(b.row.id));
  return drafts.map((draft) => draft.row);
}
