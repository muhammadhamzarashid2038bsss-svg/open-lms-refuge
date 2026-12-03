"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  dayMonthLabel,
  dayNumber,
  sessionsOnDay,
  visibleWeekdays,
  weekdayShort,
  weekRangeLabel,
  type WeekBoardSession,
} from "@/lib/lms/week-board";
import { deviceTimeZone, displayTimeZone, todayInDisplayedWeek, type WeekdayName } from "@/lib/lms/timetable";
import { DASHBOARD_TONES, toneClasses, cx, type Tone } from "@/src/components/ui/tones";

const chevronClass =
  "inline-flex min-h-11 items-center gap-1 rounded-lg border border-line bg-card px-2.5 text-sm font-medium text-ink focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ink";

function parsedNow(nowIso: string | undefined): Date | null {
  if (!nowIso) return null;
  const parsed = new Date(nowIso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function courseTones(sessions: readonly WeekBoardSession[]): Map<string, Tone> {
  const keys = [...new Set(sessions.map((session) => session.courseKey))].sort();
  const tones = new Map<string, Tone>();
  keys.forEach((key, index) => {
    tones.set(key, DASHBOARD_TONES[index % DASHBOARD_TONES.length] ?? "sky");
  });
  return tones;
}

function TodayMark({ tone }: { tone: Tone }) {
  return (
    <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold leading-4 text-on-accent", toneClasses[tone].solid)}>
      Today
    </span>
  );
}

function EmptyWeek() {
  return (
    <div className="flex items-center gap-2 text-sm text-muted">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" className="shrink-0">
        <rect x="4" y="6" width="20" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M4 11h20M9 4v4M19 4v4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <p>No classes this week</p>
    </div>
  );
}

function ClassBlock({ session, tone, fullName = false }: { session: WeekBoardSession; tone: Tone; fullName?: boolean }) {
  const colors = toneClasses[tone];
  return (
    <article data-course-key={session.courseKey} className={cx("min-w-0 rounded-lg px-2 py-1.5", colors.fill, colors.ink)}>
      <p className="text-sm font-semibold tabular-nums leading-tight">{session.startTime}</p>
      <p className={cx("text-sm leading-tight", !fullName && "truncate")}>{session.courseName}</p>
      {session.detail ? <p className="sr-only">{session.detail}</p> : null}
    </article>
  );
}

/// A compact week of classes. Pass a plain list. This does not fetch, so a
/// teacher screen can reuse it later with that teacher's own sessions.
/// Today follows the centre clock when that zone can be read, and the phone
/// clock only when it cannot. That is the same rule as the sidebar clock.
export function WeekBoard({
  sessions,
  weekOf,
  timeZone = null,
  previousHref,
  nextHref,
  nowIso,
  todayHref,
  roleTone = "sky",
}: {
  sessions: readonly WeekBoardSession[];
  weekOf: string;
  timeZone?: string | null;
  previousHref: string;
  nextHref: string;
  nowIso?: string;
  /// Optional jump to a schedule section on the same page. The learner home
  /// uses this week board itself, so it does not pass a second today link.
  todayHref?: string;
  roleTone?: Tone;
}) {
  const headingId = useId();
  const centreZone = displayTimeZone(timeZone);
  const [phoneZone, setPhoneZone] = useState<string | undefined>(undefined);
  const [liveNow, setLiveNow] = useState<Date | null>(null);
  const [picked, setPicked] = useState<WeekdayName | null>(null);

  useEffect(() => {
    if (centreZone) return;
    setPhoneZone(deviceTimeZone());
  }, [centreZone]);

  useEffect(() => {
    if (nowIso) return;
    setLiveNow(new Date());
  }, [nowIso]);

  const now = parsedNow(nowIso) ?? liveNow;
  const zone = centreZone ?? phoneZone;
  const today = now && zone ? todayInDisplayedWeek(weekOf, zone, now) : null;
  const days = visibleWeekdays(sessions);
  const tones = courseTones(sessions);
  const range = weekRangeLabel(weekOf);
  const selected = picked && days.includes(picked) ? picked : today && days.includes(today) ? today : (days[0] ?? "MONDAY");
  const selectedSessions = sessionsOnDay(sessions, selected);
  const weekEmpty = sessions.length === 0;
  const roleFill = toneClasses[roleTone].fill;

  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-card p-4 shadow-sm md:p-5"
    >
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 id={headingId} className="text-xl font-semibold text-ink">
            This week
          </h2>
          {range ? <p className="hidden text-sm text-muted md:block">Week of {range}</p> : null}
        </div>
        <div className="hidden flex-wrap gap-2 md:flex">
          <Link className={chevronClass} href={previousHref}>
            <ChevronLeft aria-hidden="true" className="size-4 shrink-0" />
            Previous week
          </Link>
          <Link className={chevronClass} href={nextHref}>
            Next week
            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
          </Link>
        </div>
      </div>

      {/* Phones only. Desktop keeps the text links above. */}
      <div className="flex items-center gap-2 md:hidden">
        <Link aria-label="Previous week" className={cx(chevronClass, "px-2")} href={previousHref}>
          <ChevronLeft aria-hidden="true" className="size-4 shrink-0" />
        </Link>
        <p className="min-w-0 flex-1 text-center text-sm font-medium text-ink">{range ? `Week of ${range}` : "This week"}</p>
        <Link aria-label="Next week" className={cx(chevronClass, "px-2")} href={nextHref}>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
        </Link>
      </div>

      {weekEmpty ? <EmptyWeek /> : null}

      {/* Chips wrap onto the next line. A phone must not scroll sideways to see Friday. */}
      <div data-week-layout="days" className="flex min-w-0 flex-col gap-3 md:hidden">
        <p className="text-sm text-ink">
          {sessions.length} {sessions.length === 1 ? "class" : "classes"} this week
        </p>
        <div className="flex flex-wrap gap-2">
          {days.map((day) => {
            const isSelected = day === selected;
            const isToday = day === today;
            const count = sessionsOnDay(sessions, day).length;
            const date = dayNumber(weekOf, day);
            const role = toneClasses[roleTone];
            return (
              <button
                key={day}
                type="button"
                data-week-day={day}
                aria-pressed={isSelected}
                aria-current={isToday ? "date" : undefined}
                className={cx(
                  "inline-flex min-h-11 min-w-11 flex-col items-center justify-center rounded-xl px-2 py-1 text-sm font-medium",
                  weekEmpty
                    ? "bg-transparent text-faint ring-1 ring-line"
                    : isSelected
                      ? cx(role.solid, "text-on-accent", isToday && cx("ring-2 ring-offset-2 ring-offset-page", role.ring))
                      : cx("bg-page text-ink", isToday ? cx("ring-2 ring-offset-2 ring-offset-page", role.ring) : "ring-1 ring-line"),
                )}
                onClick={() => setPicked(day)}
              >
                <span>{weekdayShort(day)}</span>
                {date != null ? <span className="text-base font-semibold leading-none">{date}</span> : null}
                {count === 1 ? <span aria-hidden="true" className="mt-0.5 size-1.5 rounded-full bg-current" /> : null}
                {count >= 2 ? (
                  <span className="mt-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-inverse px-1 text-[10px] font-semibold leading-4 text-on-inverse">
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {weekEmpty ? null : (
          <ul aria-label={weekdayShort(selected)} data-week-day-list="" className="flex min-w-0 flex-col gap-2">
            {selectedSessions.length === 0 ? <li className="text-sm text-faint">–</li> : null}
            {selectedSessions.map((session) => (
              <li key={session.id} className="min-w-0">
                <ClassBlock fullName session={session} tone={tones.get(session.courseKey) ?? "sky"} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div
        data-week-layout="columns"
        className="hidden min-w-0 divide-x divide-line md:grid"
        style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
      >
        {days.map((day) => {
          const isToday = day === today;
          const blocks = sessionsOnDay(sessions, day);
          const quiet = weekEmpty ? "font-medium text-faint" : "text-ink";
          return (
            <div
              key={day}
              data-week-column={day}
              aria-current={isToday ? "date" : undefined}
              className={cx("flex min-w-0 flex-col gap-2 px-2 py-1", isToday && roleFill)}
            >
              <div className="min-w-0">
                <h3 className={cx("flex min-w-0 flex-wrap items-center gap-1.5 text-sm font-semibold", quiet)}>
                  {isToday && todayHref ? (
                    <Link href={todayHref} className="underline decoration-faint underline-offset-2">
                      {weekdayShort(day)}
                      <span className="sr-only">, Today&apos;s classes</span>
                    </Link>
                  ) : (
                    weekdayShort(day)
                  )}
                  {isToday ? (
                    <span aria-hidden={todayHref ? true : undefined}>
                      <TodayMark tone={roleTone} />
                    </span>
                  ) : null}
                </h3>
                <p className={cx("text-xs", weekEmpty ? "text-faint" : "text-muted")}>{dayMonthLabel(weekOf, day)}</p>
              </div>
              {weekEmpty ? null : blocks.length === 0 ? <p className="text-sm text-faint">–</p> : null}
              {weekEmpty
                ? null
                : blocks.map((session) => (
                    <ClassBlock key={session.id} session={session} tone={tones.get(session.courseKey) ?? "sky"} />
                  ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
