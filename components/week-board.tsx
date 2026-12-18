"use client";

import { useId, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  dayMonthLabel,
  dayNumber,
  sessionsOnDay,
  shortWeekLabel,
  visibleWeekdays,
  weekRangeLabel,
  type WeekBoardSession,
} from "@/lib/lms/week-board";
import { useT } from "@/components/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/messages-en";
import { deviceTimeZone, displayTimeZone, localDateOfInstant, todayInDisplayedWeek, type WeekdayName } from "@/lib/lms/timetable";
import { DASHBOARD_TONES, toneClasses, cx, type Tone } from "@/src/components/ui/tones";

const WEEKDAY_KEY: Record<WeekdayName, MessageKey> = {
  MONDAY: "weekday.MONDAY",
  TUESDAY: "weekday.TUESDAY",
  WEDNESDAY: "weekday.WEDNESDAY",
  THURSDAY: "weekday.THURSDAY",
  FRIDAY: "weekday.FRIDAY",
  SATURDAY: "weekday.SATURDAY",
  SUNDAY: "weekday.SUNDAY",
};

const chevronClass =
  "inline-flex h-11 min-h-11 items-center gap-1 rounded-lg border border-line bg-card px-2.5 text-sm font-medium text-ink focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ink lg:h-9 lg:min-h-9 lg:px-2";

/// About 36px. The phone header is one row, so the arrows stay small.
const phoneChevronClass =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-ink focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ink";

function parsedNow(nowIso: string | undefined): Date | null {
  if (!nowIso) return null;
  const parsed = new Date(nowIso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function ignoreStore(): () => void {
  return () => {};
}

// The centre clock is known on the server. The phone zone and the current
// time are not. These snapshots stay fixed after the first client read so
// React can hydrate without guessing a different day.
let phoneZoneSnapshot: string | undefined;
let liveNowSnapshot: Date | null = null;

function readPhoneZone(): string | undefined {
  phoneZoneSnapshot ??= deviceTimeZone();
  return phoneZoneSnapshot;
}

function readLiveNow(): Date | null {
  liveNowSnapshot ??= new Date();
  return liveNowSnapshot;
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
  const t = useT();
  const colors = toneClasses[tone];
  return (
    <span className={cx("inline-flex items-center rounded-full border bg-card px-1.5 py-0.5 text-xs font-medium leading-4", colors.ink, colors.border)}>
      {t("week.today")}
    </span>
  );
}

function EmptyWeek() {
  const t = useT();
  return (
    <div className="flex items-center gap-2 text-sm text-muted">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" className="shrink-0">
        <rect x="4" y="6" width="20" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M4 11h20M9 4v4M19 4v4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <p>{t("week.empty")}</p>
    </div>
  );
}

function ClassBlock({
  session,
  tone,
  fullName = false,
  singleLine = false,
}: {
  session: WeekBoardSession;
  tone: Tone;
  fullName?: boolean;
  singleLine?: boolean;
}) {
  const colors = toneClasses[tone];
  const full = `${session.startTime} ${session.courseName}`;
  return (
    <article
      data-course-key={session.courseKey}
      title={singleLine ? full : undefined}
      className="flex min-w-0 overflow-hidden rounded-lg border border-line bg-card"
    >
      <span data-course-bar="" className={cx("w-1 shrink-0", colors.accentBg)} aria-hidden="true" />
      {singleLine ? (
        <p className="min-w-0 truncate px-2 py-1.5 text-sm leading-5 text-ink">
          <span className="font-semibold tabular-nums">{session.startTime}</span> {session.courseName}
          {session.detail ? <span className="sr-only"> {session.detail}</span> : null}
        </p>
      ) : (
        <div className="min-w-0 px-2 py-1.5">
          <p className="text-sm font-semibold tabular-nums leading-tight text-ink">{session.startTime}</p>
          <p className={cx("text-sm font-normal leading-tight text-ink", !fullName && "truncate")}>{session.courseName}</p>
          {session.detail ? <p className="sr-only">{session.detail}</p> : null}
        </div>
      )}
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
  const t = useT();
  const centreZone = displayTimeZone(timeZone);
  const phoneZone = useSyncExternalStore(ignoreStore, readPhoneZone, () => undefined);
  const liveNow = useSyncExternalStore(ignoreStore, readLiveNow, () => null);
  const [picked, setPicked] = useState<WeekdayName | null>(null);

  const now = parsedNow(nowIso) ?? liveNow;
  const zone = centreZone ?? phoneZone;
  const today = now && zone ? todayInDisplayedWeek(weekOf, zone, now) : null;
  const todayCivil = now && zone ? localDateOfInstant(now, zone) : null;
  const days = visibleWeekdays(sessions);
  const tones = courseTones(sessions);
  const range = weekRangeLabel(weekOf);
  const shortRange = shortWeekLabel(weekOf, todayCivil?.year ?? null);
  const classCount = sessions.length === 1 ? t("week.classesOne", { count: sessions.length }) : t("week.classesMany", { count: sessions.length });
  const selected = picked && days.includes(picked) ? picked : today && days.includes(today) ? today : (days[0] ?? "MONDAY");
  const selectedSessions = sessionsOnDay(sessions, selected);
  const weekEmpty = sessions.length === 0;
  const todayWash = `color-mix(in srgb, var(--${roleTone}-fill) 5%, transparent)`;

  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-card p-4 shadow-sm lg:gap-2 lg:p-3"
    >
      {/* Always in the tree. The desktop title below is hidden from the reader so the name is not said twice. */}
      <h2 id={headingId} className="sr-only">
        {t("week.this")}
      </h2>
      {/* Below 640px the header is one row: small arrows, the short week, and the count.
          From 640px the title, the full week, and the text links stay as they were. */}
      <div className="flex items-center gap-2 sm:hidden">
        <Link aria-label={t("week.previous")} className={phoneChevronClass} href={previousHref}>
          <ChevronLeft aria-hidden="true" className="size-4 shrink-0" />
        </Link>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-sm font-medium text-ink" aria-hidden="true">
            {shortRange ?? t("week.this")}
          </p>
          {range ? <p className="sr-only">{t("week.of", { range })}</p> : null}
          <p className="text-xs text-muted">{classCount}</p>
        </div>
        <Link aria-label={t("week.next")} className={phoneChevronClass} href={nextHref}>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
        </Link>
      </div>
      <div className="hidden min-w-0 items-center justify-between gap-3 sm:flex">
        <div className="flex min-w-0 flex-col lg:flex-row lg:items-baseline lg:gap-2">
          <p aria-hidden="true" className="shrink-0 text-xl font-semibold text-ink lg:text-lg">
            {t("week.this")}
          </p>
          {range ? <p className="truncate text-sm text-muted">{t("week.of", { range })}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className={chevronClass} href={previousHref}>
            <ChevronLeft aria-hidden="true" className="size-4 shrink-0" />
            {t("week.previous")}
          </Link>
          <Link className={chevronClass} href={nextHref}>
            {t("week.next")}
            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
          </Link>
        </div>
      </div>

      {weekEmpty ? <EmptyWeek /> : null}

      {/* Chips wrap onto the next line. A phone must not scroll sideways to see Friday. */}
      <div data-week-layout="days" className="flex min-w-0 flex-col gap-3 md:hidden">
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
                      ? cx(role.solid, "text-on-accent")
                      : cx("bg-page text-ink", isToday ? cx("ring-2", role.ring) : "ring-1 ring-line"),
                )}
                onClick={() => setPicked(day)}
              >
                <span>{t(WEEKDAY_KEY[day])}</span>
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
          <ul aria-label={t(WEEKDAY_KEY[selected])} data-week-day-list="" className="flex min-w-0 flex-col gap-2">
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
              className="flex min-h-[72px] min-w-0 flex-col gap-1 px-2 py-1"
              style={isToday ? { backgroundColor: todayWash } : undefined}
            >
              <h3 className={cx("flex min-w-0 flex-nowrap items-center gap-1.5 whitespace-nowrap text-sm font-semibold leading-5", quiet)}>
                {isToday && todayHref ? (
                  <Link href={todayHref} className="underline decoration-faint underline-offset-2">
                    {t(WEEKDAY_KEY[day])}
                    <span className="sr-only">, {t("week.todayClasses")}</span>
                  </Link>
                ) : (
                  t(WEEKDAY_KEY[day])
                )}
                <span className={cx("font-normal", weekEmpty ? "text-faint" : "text-muted")}>{dayMonthLabel(weekOf, day)}</span>
                {isToday ? (
                  <span aria-hidden={todayHref ? true : undefined}>
                    <TodayMark tone={roleTone} />
                  </span>
                ) : null}
              </h3>
              {weekEmpty ? null : blocks.length === 0 ? <p className="text-sm leading-none text-faint">–</p> : null}
              {weekEmpty
                ? null
                : blocks.map((session) => (
                    <ClassBlock key={session.id} singleLine session={session} tone={tones.get(session.courseKey) ?? "sky"} />
                  ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
