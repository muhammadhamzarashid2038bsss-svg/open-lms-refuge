// Plain week layout for a list of classes. The component does not load data.
// A learner query and, later, a teacher query can both pass this shape.
// Saturday and Sunday are omitted when empty so a phone is not asked to
// scroll through two blank days.

import {
  WEEKDAYS,
  addCalendarDays,
  formatDayMonth,
  formatShortDate,
  mondayOnOrBefore,
  parseIsoDate,
  weekdayLabel,
  type WeekdayName,
} from "./timetable";

export type WeekBoardSession = {
  id: string;
  courseKey: string;
  courseName: string;
  startTime: string;
  weekday: WeekdayName;
  /// Section or group name. The block shows the course. This is read out
  /// so two groups of the same course can be told apart.
  detail?: string;
};

export function weekdayShort(weekday: WeekdayName): string {
  return weekdayLabel(weekday).slice(0, 3);
}

export function visibleWeekdays(sessions: readonly { weekday: WeekdayName }[]): WeekdayName[] {
  const busy = new Set(sessions.map((session) => session.weekday));
  return WEEKDAYS.filter((day) => {
    if (day === "SATURDAY" || day === "SUNDAY") return busy.has(day);
    return true;
  });
}

export function sessionsOnDay(sessions: readonly WeekBoardSession[], day: WeekdayName): WeekBoardSession[] {
  return sessions
    .filter((session) => session.weekday === day)
    .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.courseName.localeCompare(b.courseName) || a.id.localeCompare(b.id));
}

export function weekRangeLabel(weekOf: string): string | null {
  const parsed = parseIsoDate(weekOf);
  if (!parsed) return null;
  const monday = mondayOnOrBefore(parsed);
  return `${formatShortDate(monday)} to ${formatShortDate(addCalendarDays(monday, 6))}`;
}

/// Phone header, for example "30 Nov – 6 Dec". The year is added only when
/// the week is not in the current year. A missing clock keeps the year so
/// a week in another year is not shown as if it were this year.
export function shortWeekLabel(weekOf: string, currentYear: number | null): string | null {
  const parsed = parseIsoDate(weekOf);
  if (!parsed) return null;
  const start = mondayOnOrBefore(parsed);
  const end = addCalendarDays(start, 6);
  const showYear = currentYear === null || start.year !== currentYear || end.year !== currentYear;
  const startText = showYear ? formatShortDate(start) : formatDayMonth(start);
  const endText = showYear ? formatShortDate(end) : formatDayMonth(end);
  return `${startText} – ${endText}`;
}

export function dayMonthLabel(weekOf: string, day: WeekdayName): string | null {
  const parsed = parseIsoDate(weekOf);
  if (!parsed) return null;
  const date = addCalendarDays(mondayOnOrBefore(parsed), WEEKDAYS.indexOf(day));
  return formatDayMonth(date);
}

/// The date number only, for a phone chip. The desktop column still uses the month.
export function dayNumber(weekOf: string, day: WeekdayName): number | null {
  const parsed = parseIsoDate(weekOf);
  if (!parsed) return null;
  return addCalendarDays(mondayOnOrBefore(parsed), WEEKDAYS.indexOf(day)).day;
}
