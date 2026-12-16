import { addCalendarDays, formatFriendlyDate, formatShortDate, localDateOfInstant, type CivilDate } from "./timetable";
import type { Locale } from "../i18n/locale";

// Parent screens turn stored rows into short sentences. They do not invent
// totals, pass marks, or a name from an email address.
// Clock text is built only here, so a later choice of 12-hour or 24-hour
// time is a one-place change. The centre time zone is applied before this
// helper sees the clock.

const HIDDEN_GREETINGS = new Set(["account", "parent"]);

export const RECENT_ATTENDANCE = 3;
export const UPCOMING_PREVIEW = 3;
export const WORK_PREVIEW = 3;

export function recordedAttendance(rows: { status: string }[]): {
  total: number;
  parts: { status: keyof AttendanceCounts; count: number }[];
} {
  const counts = attendanceCounts(rows);
  const order = ["PRESENT", "ABSENT", "LATE", "EXCUSED"] as const;
  const parts = order.filter((status) => counts[status] > 0).map((status) => ({ status, count: counts[status] }));
  return { total: parts.reduce((sum, part) => sum + part.count, 0), parts };
}

export type FamilyWorkItem = {
  assignmentId: string;
  title: string;
  subject: string;
  dueLabel: string | null;
  /// null means this assignment is not digital homework, so "not handed in" would be a guess.
  handedIn: boolean | null;
  mark: "graded" | "ungraded" | "unavailable" | "none";
  points: string | null;
  maxPoints: string | null;
};

export function familyWorkItems(
  grades: { assignmentId: string; title: string; subject: string; maxPoints: string; state: "graded" | "ungraded" | "unavailable"; points: string | null }[],
  homework: { assignmentId: string; title: string; dueLabel: string | null; received: boolean }[],
): FamilyWorkItem[] {
  const homeworkById = new Map(homework.map((row) => [row.assignmentId, row]));
  const seen = new Set<string>();
  const items: FamilyWorkItem[] = [];
  for (const grade of grades) {
    if (seen.has(grade.assignmentId)) continue;
    seen.add(grade.assignmentId);
    const home = homeworkById.get(grade.assignmentId);
    items.push({
      assignmentId: grade.assignmentId,
      title: grade.title,
      subject: grade.subject,
      dueLabel: home?.dueLabel ?? null,
      handedIn: home ? home.received : null,
      mark: grade.state,
      points: grade.state === "graded" ? grade.points : null,
      maxPoints: grade.maxPoints,
    });
  }
  for (const home of homework) {
    if (seen.has(home.assignmentId)) continue;
    seen.add(home.assignmentId);
    items.push({
      assignmentId: home.assignmentId,
      title: home.title,
      subject: "",
      dueLabel: home.dueLabel,
      handedIn: home.received,
      mark: "none",
      points: null,
      maxPoints: null,
    });
  }
  return items;
}

export function partitionFamilyWork(items: FamilyWorkItem[]): {
  toHandIn: FamilyWorkItem[];
  marked: FamilyWorkItem[];
  waiting: FamilyWorkItem[];
  handedIn: FamilyWorkItem[];
} {
  const toHandIn: FamilyWorkItem[] = [];
  const marked: FamilyWorkItem[] = [];
  const waiting: FamilyWorkItem[] = [];
  const handedIn: FamilyWorkItem[] = [];
  for (const item of items) {
    if (item.handedIn === false) {
      toHandIn.push(item);
      continue;
    }
    if (item.mark === "graded" && item.points && item.maxPoints) {
      marked.push(item);
      continue;
    }
    if (item.handedIn === true && item.mark !== "ungraded" && item.mark !== "unavailable") {
      handedIn.push(item);
      continue;
    }
    waiting.push(item);
  }
  return { toHandIn, marked, waiting, handedIn };
}

const WEEKDAYS_MY = ["တနင်္ဂနွေ", "တနင်္လာ", "အင်္ဂါ", "ဗုဒ္ဓဟူး", "ကြာသပတေး", "သောကြာ", "စနေ"];
const MONTHS_MY = ["ဇန်နဝါရီ", "ဖေဖော်ဝါရီ", "မတ်", "ဧပြီ", "မေ", "ဇွန်", "ဇူလိုင်", "သြဂုတ်", "စက်တင်ဘာ", "အောက်တိုဘာ", "နိုဝင်ဘာ", "ဒီဇင်ဘာ"];

/// "Fri 4 Dec" in English. Myanmar uses the same day and month, with a weekday
/// name a parent can read. Digits stay as the existing helpers print them.
export function formatFamilyDate(date: CivilDate, locale: Locale = "en"): string {
  if (locale === "en") return formatFriendlyDate(date);
  const utc = new Date(Date.UTC(date.year, date.month - 1, date.day));
  const weekday = WEEKDAYS_MY[utc.getUTCDay()] ?? "";
  const month = MONTHS_MY[date.month - 1] ?? "";
  return `${weekday} ${date.day} ${month}`;
}

export function formatFamilyMonth(date: CivilDate, locale: Locale = "en"): string {
  if (locale === "en") return formatShortDate(date).split(" ").slice(1).join(" ");
  const month = MONTHS_MY[date.month - 1] ?? "";
  return `${month} ${date.year}`;
}

export function formatFamilyClock(clock: string, locale: Locale = "en"): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
  if (!match) return clock;
  let hour = Number(match[1]);
  const minute = match[2];
  if (!Number.isInteger(hour) || hour > 23) return clock;
  const suffix = hour >= 12 ? "pm" : "am";
  hour %= 12;
  if (hour === 0) hour = 12;
  if (locale === "en") return `${hour}:${minute} ${suffix}`;
  const period = suffix === "am" ? (hour === 12 ? "ည" : "မနက်") : hour === 12 ? "မွန်းတည့်" : hour < 4 ? "နေ့လယ်" : "ညနေ";
  return `${hour}:${minute} ${period}`;
}

export function formatFamilyRange(start: string, end: string, locale: Locale = "en"): string {
  if (!start) return "";
  if (!end) return formatFamilyClock(start, locale);
  return `${formatFamilyClock(start, locale)}–${formatFamilyClock(end, locale)}`;
}

export type ClassWhen = "today" | "tomorrow" | "later" | "earlier";

function sameDay(left: { year: number; month: number; day: number }, right: { year: number; month: number; day: number }): boolean {
  return left.year === right.year && left.month === right.month && left.day === right.day;
}

/// Classes whose end time has passed are "earlier" only on the centre's
/// current day. They are not described as held. A missing day is omitted.
export function classDayBucket(startsAt: Date, endsAt: Date, timeZone: string, now: Date): ClassWhen | null {
  const today = localDateOfInstant(now, timeZone);
  const startDay = localDateOfInstant(startsAt, timeZone);
  if (!today || !startDay) return endsAt.getTime() > now.getTime() ? "later" : null;
  if (endsAt.getTime() <= now.getTime()) return sameDay(startDay, today) ? "earlier" : null;
  if (sameDay(startDay, today)) return "today";
  if (sameDay(startDay, addCalendarDays(today, 1))) return "tomorrow";
  return "later";
}

export function comingClasses<T extends { when: string }>(rows: T[]): T[] {
  return rows.filter((row) => row.when === "today" || row.when === "tomorrow" || row.when === "later");
}

/// The next class is the earliest meeting whose end has not passed.
/// A class that is underway counts. The comparison uses the instants
/// themselves, so it does not depend on a calendar date alone. Callers
/// must build those instants in the learning centre's time zone.
export function chooseNextMeeting<T extends { startsAt: Date; endsAt: Date }>(rows: T[], now: Date): T | null {
  const nowMs = now.getTime();
  let best: T | null = null;
  for (const row of rows) {
    if (row.endsAt.getTime() <= nowMs) continue;
    if (!best || row.startsAt.getTime() < best.startsAt.getTime()) best = row;
  }
  return best;
}

export function parentGreetingName(displayName: string | null | undefined): string | null {
  const name = displayName?.replace(/\s+/g, " ").trim() ?? "";
  if (!name || name.includes("@") || name.includes(".")) return null;
  if (HIDDEN_GREETINGS.has(name.toLowerCase())) return null;
  return name;
}

export function formatMark(value: string): string {
  const trimmed = value.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return value;
  const number = Number(trimmed);
  if (!Number.isFinite(number)) return value;
  return String(number);
}

export type AttendanceCounts = {
  PRESENT: number;
  ABSENT: number;
  LATE: number;
  EXCUSED: number;
};

export function attendanceCounts(rows: { status: string }[]): AttendanceCounts {
  const counts: AttendanceCounts = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 };
  for (const row of rows) {
    if (row.status === "PRESENT" || row.status === "ABSENT" || row.status === "LATE" || row.status === "EXCUSED") {
      counts[row.status] += 1;
    }
  }
  return counts;
}
