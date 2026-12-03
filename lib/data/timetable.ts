import { Prisma, type DeliveryMode, type SessionStatus } from "../../generated/prisma/client";
import { prisma } from "../db";
import { canManageResource, canReadResource, canReadSection, legacySectionCourseMatch, type Actor } from "../auth/permissions";
import { authorizeOffering, OFFERING_INACTIVE, offeringForStoredRow, resolveSectionOffering, resourceReadFilter, storedOfferingFilter } from "../auth/offering-access";
import type { WeekBoardSession } from "../lms/week-board";
import {
  addCalendarDays,
  clockOfInstant,
  dayBounds,
  deliveryLabel,
  formatCivilDate,
  formatShortDate,
  isUuid,
  localDateOfInstant,
  materialLabel,
  mondayOnOrBefore,
  parseIsoDate,
  sessionInstants,
  validateMeetingUrl,
  validateTimetableInput,
  weekBounds,
  weekdayLabel,
  weekdayOfInstant,
  WEEKDAYS,
  type DeliveryModeName,
  type TimetableInput,
  type WeekdayName,
} from "../lms/timetable";

type Db = typeof prisma;
type Tx = Prisma.TransactionClient;

const DENIED = "You cannot change this timetable.";

export type TimetableFailure = { ok: false; code: "denied" | "invalid"; message: string };

export type TimetableSessionView = {
  id: string;
  title: string;
  weekday: WeekdayName;
  startTime: string;
  endTime: string;
  deliveryMode: DeliveryModeName;
  deliveryLabel: string;
  status: SessionStatus;
  joinHref: string | null;
  meetingUrlForEdit: string | null;
  materialHref: string | null;
  materialLabel: string | null;
  linkedResourceId: string | null;
  subjectLabel: string | null;
  inPersonNote: string | null;
  canDelete: boolean;
};

export type TimetableResourceOption = {
  id: string;
  title: string;
  resourceType: string;
};

export type WeeklyTimetable = {
  sectionId: string;
  offeringId: string | null;
  sectionName: string;
  courseId: string;
  courseTitle: string;
  timezone: string;
  weekOf: string;
  weekLabel: string;
  previousWeek: string;
  nextWeek: string;
  canManage: boolean;
  days: {
    weekday: WeekdayName;
    label: string;
    dateLabel: string;
    sessions: TimetableSessionView[];
  }[];
  resources: TimetableResourceOption[];
};

export type WeeklyTimetableResult =
  | { kind: "hidden" }
  | { kind: "invalid-timezone" }
  | { kind: "choose-offering" }
  | { kind: "ok"; timetable: WeeklyTimetable };

export type TodayClass = {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  courseTitle: string;
  sectionName: string;
  sectionId: string;
  deliveryMode: DeliveryModeName;
  deliveryLabel: string;
  joinHref: string | null;
  materialHref: string | null;
  materialLabel: string | null;
  inPersonNote: string | null;
};

export type TodayResult = { ok: true; classes: TodayClass[] } | { ok: false; message: string };

function denied(): TimetableFailure {
  return { ok: false, code: "denied", message: DENIED };
}

function invalid(message: string): TimetableFailure {
  return { ok: false, code: "invalid", message };
}

const sectionSelect = {
  id: true,
  name: true,
  courseId: true,
  centerId: true,
  center: { select: { timezone: true } },
  course: {
    select: {
      id: true,
      title: true,
      centerId: true,
      sections: { select: { id: true } },
      center: { select: { timezone: true } },
    },
  },
  offerings: {
    select: { id: true, courseId: true, active: true, course: { select: { title: true } } },
  },
} as const;

async function loadSection(sectionId: string, db: Db) {
  if (!isUuid(sectionId)) return null;
  return db.section.findUnique({ where: { id: sectionId }, select: sectionSelect });
}

function sectionScope(section: { id: string; centerId: string }) {
  return { id: section.id, centerId: section.centerId };
}

type ResourceRow = {
  id: string;
  title: string;
  resourceType: string;
  externalUrl: string | null;
  storageKey: string | null;
  sectionId: string | null;
  offeringId: string | null;
  courseId: string;
};

function materialHrefFor(
  resource: ResourceRow,
  viewerIsLearner: boolean,
  sectionId: string,
  courseId: string,
): { href: string; label: string } | null {
  if (resource.externalUrl?.startsWith("https://")) {
    return { href: resource.externalUrl, label: materialLabel(resource.resourceType) };
  }
  if ((resource.resourceType === "PDF" || resource.resourceType === "AUDIO") && resource.storageKey) {
    return { href: `/api/resources/${resource.id}/download`, label: materialLabel(resource.resourceType) };
  }
  if (resource.resourceType === "TEXT") {
    const href = viewerIsLearner
      ? `/student/sections/${sectionId}#lesson-${resource.id}`
      : `/courses/${courseId}#lesson-${resource.id}`;
    return { href, label: materialLabel(resource.resourceType) };
  }
  return null;
}

function toSessionView(input: {
  row: {
    id: string;
    title: string;
    startsAt: Date;
    endsAt: Date;
    deliveryMode: DeliveryMode;
    meetingUrl: string | null;
    status: SessionStatus;
    linkedResourceId: string | null;
    linkedResource: ResourceRow | null;
    attendanceRecords: { id: string }[];
    lessonProgress: { id: string }[];
  };
  timeZone: string;
  canManage: boolean;
  viewerIsLearner: boolean;
  sectionId: string;
  courseId: string;
  subjectLabel?: string | null;
  centerId: string;
  courseSectionIds: string[];
  sectionCourseId: string | null;
  activeOfferingCourseIds: string[];
  sectionOfferings?: { id: string; courseId: string; active: boolean }[];
  actor: Actor;
}): TimetableSessionView | null {
  const weekday = weekdayOfInstant(input.row.startsAt, input.timeZone);
  const startTime = clockOfInstant(input.row.startsAt, input.timeZone);
  const endTime = clockOfInstant(input.row.endsAt, input.timeZone);
  if (!weekday || !startTime || !endTime) return null;
  const mode = input.row.deliveryMode;
  const cancelled = input.row.status === "CANCELLED";
  const meeting = input.row.meetingUrl ? validateMeetingUrl(input.row.meetingUrl) : null;
  const joinHref = !cancelled && mode === "LIVE_ONLINE" && meeting?.ok ? meeting.url : null;
  let materialHref: string | null = null;
  let materialLabelText: string | null = null;
  const resource = input.row.linkedResource;
  if (!cancelled && resource) {
    // Learners keep the offering and the old section-file match. A teacher link
    // uses the same three file kinds: course-wide, this offering, or this group.
    const legacyCourseMatch = input.viewerIsLearner && resource.sectionId && !resource.offeringId
      ? legacySectionCourseMatch({
          resourceCourseId: resource.courseId,
          sectionCourseId: input.sectionCourseId,
          matchingActiveOfferingCount: input.activeOfferingCourseIds.filter((courseId) => courseId === resource.courseId).length,
        })
      : undefined;
    const offeringsHere = input.sectionOfferings ?? [];
    const teacherCourseOfferingIds = input.actor.role === "TEACHER" && !resource.sectionId && !resource.offeringId
      ? offeringsHere.filter((offering) => offering.active && offering.courseId === resource.courseId).map((offering) => offering.id)
      : undefined;
    const allowed = canReadResource(input.actor, {
      id: resource.id,
      centerId: input.centerId,
      sectionId: resource.sectionId,
      ...(input.viewerIsLearner ? { offeringId: resource.offeringId, legacyCourseMatch } : {}),
      ...(input.actor.role === "TEACHER"
        ? {
            offeringId: resource.offeringId,
            legacyTeacherMatch: resource.sectionId && !resource.offeringId
              ? offeringsHere.some(
                  (offering) => offering.active && offering.courseId === resource.courseId && input.actor.assignedOfferingIds.includes(offering.id),
                )
              : undefined,
            ...(teacherCourseOfferingIds ? { courseOfferingIds: teacherCourseOfferingIds } : {}),
          }
        : {}),
      courseSectionIds: input.courseSectionIds,
    });
    if (allowed) {
      const opened = materialHrefFor(resource, input.viewerIsLearner, input.sectionId, input.courseId);
      materialHref = opened?.href ?? null;
      materialLabelText = opened?.label ?? null;
    }
  }
  return {
    id: input.row.id,
    title: input.row.title,
    weekday,
    startTime,
    endTime,
    deliveryMode: mode,
    deliveryLabel: deliveryLabel(mode),
    status: input.row.status,
    joinHref,
    meetingUrlForEdit: input.canManage ? input.row.meetingUrl : null,
    materialHref,
    materialLabel: materialLabelText,
    linkedResourceId: input.row.linkedResourceId,
    subjectLabel: input.subjectLabel ?? null,
    inPersonNote: !cancelled && mode === "IN_PERSON" ? "Come to class in person." : null,
    canDelete: input.row.attendanceRecords.length === 0 && input.row.lessonProgress.length === 0,
  };
}

async function assertLinkableResource(
  actor: Actor,
  section: NonNullable<Awaited<ReturnType<typeof loadSection>>>,
  offering: { id: string; courseId: string },
  resourceId: string | null,
  db: Db,
): Promise<{ ok: true } | TimetableFailure> {
  if (!resourceId) return { ok: true };
  if (!isUuid(resourceId)) return invalid("That lesson is not part of this section.");
  const resource = await db.resource.findUnique({
    where: { id: resourceId },
    select: {
      id: true,
      sectionId: true,
      offeringId: true,
      courseId: true,
      course: { select: { centerId: true, sections: { select: { id: true } }, offerings: { select: { id: true } } } },
    },
  });
  // The open subject decides the course. A course-wide file of that course can
  // be linked. A file saved for one offering can be linked only to that offering.
  // An older group file must name this same group and this same course.
  if (!resource || resource.courseId !== offering.courseId) {
    return invalid("That lesson is not part of this section.");
  }
  if (resource.offeringId && resource.offeringId !== offering.id) {
    return invalid("That lesson is not part of this section.");
  }
  if (resource.sectionId && resource.sectionId !== section.id) {
    return invalid("That lesson is not part of this section.");
  }
  const allowed = canManageResource(actor, {
    id: resource.id,
    centerId: resource.course.centerId,
    sectionId: resource.sectionId,
    offeringId: resource.offeringId,
    courseSectionIds: resource.course.sections.map((row) => row.id),
    courseOfferingIds: resource.course.offerings.map((row) => row.id),
  });
  if (!allowed) return invalid("That lesson is not part of this section.");
  return { ok: true };
}

const SECTION_OVERLAP = "This time overlaps another class in this section. Pick a different time.";
const TEACHER_OVERLAP = "This time overlaps another class for a teacher of this subject. Pick a different time.";
export const TEACHER_ASSIGNMENT_OVERLAP = "This teacher already has another class at that time. Change the classes or the start date.";

type MeetingLock = { kind: "offering" | "section" | "teacher"; id: string };

/// Locks are namespaced and taken in one sorted order. A section key cannot
/// match a teacher key, and two saves cannot each wait for the other's lock.
/// PostgreSQL holds these until the transaction ends, including across processes.
async function lockMeetings(tx: Tx, locks: MeetingLock[]): Promise<void> {
  const sorted = [...locks].sort((left, right) => `${left.kind}:${left.id}`.localeCompare(`${right.kind}:${right.id}`));
  for (const lock of sorted) {
    const key = `${lock.kind}:${lock.id}`;
    if (lock.kind === "offering") {
      await tx.$queryRaw`
        SELECT 1 AS locked
        FROM (SELECT pg_advisory_xact_lock(hashtextextended(${key}, 1::bigint))) AS acquired
      `;
    } else if (lock.kind === "section") {
      await tx.$queryRaw`
        SELECT 1 AS locked
        FROM (SELECT pg_advisory_xact_lock(hashtextextended(${key}, 2::bigint))) AS acquired
      `;
    } else {
      await tx.$queryRaw`
        SELECT 1 AS locked
        FROM (SELECT pg_advisory_xact_lock(hashtextextended(${key}, 3::bigint))) AS acquired
      `;
    }
  }
}

/// The class date is the centre's calendar day. Assignment dates are calendar
/// dates too, so both are compared as UTC midnights of that civil day.
function meetingDay(startsAt: Date, timeZone: string): Date | null {
  const local = localDateOfInstant(startsAt, timeZone);
  if (!local) return null;
  return new Date(Date.UTC(local.year, local.month - 1, local.day));
}

function assignmentCovers(
  row: { startsOn: Date; endsOn: Date | null; accessClosed: boolean },
  day: Date,
): boolean {
  if (row.accessClosed) return false;
  const start = Date.UTC(row.startsOn.getUTCFullYear(), row.startsOn.getUTCMonth(), row.startsOn.getUTCDate());
  const target = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate());
  if (start > target) return false;
  if (!row.endsOn) return true;
  const end = Date.UTC(row.endsOn.getUTCFullYear(), row.endsOn.getUTCMonth(), row.endsOn.getUTCDate());
  return end >= target;
}

async function teachersForMeeting(db: Tx, offeringId: string, startsAt: Date, timeZone: string): Promise<string[]> {
  const day = meetingDay(startsAt, timeZone);
  if (!day) return [];
  const offering = await db.courseOffering.findUnique({
    where: { id: offeringId },
    select: {
      active: true,
      teachers: { select: { teacherId: true, startsOn: true, endsOn: true, accessClosed: true } },
    },
  });
  // A retired subject is not open for a new class, so it has no current teachers
  // here. An existing class on that subject is still checked in teacherIsBooked.
  if (!offering?.active) return [];
  return offering.teachers
    .filter((teacher) => assignmentCovers(teacher, day))
    .map((teacher) => teacher.teacherId)
    .sort();
}

async function teacherIsBooked(
  db: Tx,
  teacherIds: string[],
  startsAt: Date,
  endsAt: Date,
  excludeId?: string,
): Promise<boolean> {
  if (teacherIds.length === 0) return false;
  // A retired subject keeps its future classes. Those classes still occupy the
  // teacher, so an inactive offering is not a reason to ignore them. Cancelled
  // classes stay out. The assignment dates below decide whether this teacher
  // was responsible on that class's centre-local day.
  const rows = await db.classSession.findMany({
    where: {
      status: { not: "CANCELLED" },
      id: excludeId ? { not: excludeId } : undefined,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
      offering: { teachers: { some: { teacherId: { in: teacherIds }, accessClosed: false } } },
    },
    select: {
      startsAt: true,
      offering: {
        select: {
          section: { select: { center: { select: { timezone: true } } } },
          teachers: { select: { teacherId: true, startsOn: true, endsOn: true, accessClosed: true } },
        },
      },
    },
  });
  return rows.some((row) => {
    const zone = row.offering?.section.center.timezone;
    const day = zone ? meetingDay(row.startsAt, zone) : null;
    if (!day) return true;
    return row.offering?.teachers.some(
      (teacher) => teacherIds.includes(teacher.teacherId) && assignmentCovers(teacher, day),
    ) ?? false;
  });
}

async function findOfferingOverlap(
  db: Tx,
  offeringId: string,
  startsAt: Date,
  endsAt: Date,
  excludeId?: string,
): Promise<boolean> {
  const clash = await db.classSession.findFirst({
    where: {
      offeringId,
      status: { not: "CANCELLED" },
      id: excludeId ? { not: excludeId } : undefined,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    select: { id: true },
  });
  return Boolean(clash);
}

/// Rules A and B: one subject cannot double-book itself, and one learner group
/// cannot sit two subjects at once. Both are meetings in one section, and the
/// offering check covers a meeting whose stored subject is this one. Cancelled
/// meetings do not count. Touching at the boundary does not count.
async function refuseMeetingClash(
  db: Tx,
  input: {
    sectionId: string;
    offeringId: string;
    startsAt: Date;
    endsAt: Date;
    timeZone: string;
    excludeId?: string;
  },
): Promise<string | null> {
  await lockMeetings(db, [
    { kind: "section", id: input.sectionId },
    { kind: "offering", id: input.offeringId },
  ]);
  const teacherIds = await teachersForMeeting(db, input.offeringId, input.startsAt, input.timeZone);
  await lockMeetings(db, teacherIds.map((id) => ({ kind: "teacher", id })));
  if (await findOverlap(db, input.sectionId, input.startsAt, input.endsAt, input.excludeId)) return SECTION_OVERLAP;
  if (await findOfferingOverlap(db, input.offeringId, input.startsAt, input.endsAt, input.excludeId)) return SECTION_OVERLAP;
  if (await teacherIsBooked(db, teacherIds, input.startsAt, input.endsAt, input.excludeId)) return TEACHER_OVERLAP;
  return null;
}

/// A new assignment can collide with classes already on the timetable. The
/// section, subject, and teacher locks match the order used when a class is saved.
export async function teacherAssignmentConflict(
  db: Tx,
  input: { teacherId: string; offeringId: string; sectionId: string; startsOn: Date; timeZone: string },
): Promise<string | null> {
  await lockMeetings(db, [
    { kind: "section", id: input.sectionId },
    { kind: "offering", id: input.offeringId },
    { kind: "teacher", id: input.teacherId },
  ]);
  const meetings = await db.classSession.findMany({
    where: { offeringId: input.offeringId, status: { not: "CANCELLED" } },
    select: { id: true, startsAt: true, endsAt: true },
  });
  for (const meeting of meetings) {
    const day = meetingDay(meeting.startsAt, input.timeZone);
    if (!day || !assignmentCovers({ startsOn: input.startsOn, endsOn: null, accessClosed: false }, day)) continue;
    const clash = await teacherIsBooked(db, [input.teacherId], meeting.startsAt, meeting.endsAt, meeting.id);
    if (clash) return TEACHER_ASSIGNMENT_OVERLAP;
  }
  return null;
}

/// Ending an assignment only closes the date. The row stays. The teacher lock
/// is the same key a class save takes, so the two cannot pass each other.
export async function lockTeacherForAssignment(db: Tx, teacherId: string): Promise<void> {
  await lockMeetings(db, [{ kind: "teacher", id: teacherId }]);
}

async function findOverlap(
  db: Tx,
  sectionId: string,
  startsAt: Date,
  endsAt: Date,
  excludeId?: string,
): Promise<boolean> {
  const clash = await db.classSession.findFirst({
    where: {
      sectionId,
      status: { not: "CANCELLED" },
      id: excludeId ? { not: excludeId } : undefined,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    select: { id: true },
  });
  return Boolean(clash);
}

export async function listTimetableSections(actor: Actor, db: Db = prisma) {
  if (!actor.active) return [];
  if (actor.role === "TEACHER") {
    const rows = await db.section.findMany({
      where: { id: { in: actor.assignedSectionIds }, centerId: actor.centerId },
      select: { id: true, name: true, course: { select: { title: true } } },
      orderBy: { name: "asc" },
    });
    return rows.map((row) => ({ id: row.id, name: row.name, course: { title: row.course?.title ?? "No subject yet" } }));
  }
  if (actor.role === "CENTER_DIRECTOR") {
    const rows = await db.section.findMany({
      where: { centerId: actor.centerId },
      select: { id: true, name: true, course: { select: { title: true } } },
      orderBy: [{ name: "asc" }],
    });
    return rows.map((row) => ({ id: row.id, name: row.name, course: { title: row.course?.title ?? "No subject yet" } }));
  }
  return [];
}

export async function readWeeklyTimetable(
  actor: Actor,
  sectionId: string,
  weekOf: string | null,
  now = new Date(),
  db: Db = prisma,
  offeringId: string | null = null,
): Promise<WeeklyTimetableResult> {
  if (!actor.active) return { kind: "hidden" };
  const section = await loadSection(sectionId, db);
  if (!section || !canReadSection(actor, sectionScope(section))) return { kind: "hidden" };
  const timeZone = section.center.timezone;
  if (!localDateOfInstant(now, timeZone)) return { kind: "invalid-timezone" };

  const requested = weekOf ? parseIsoDate(weekOf) : localDateOfInstant(now, timeZone);
  if (!requested) return { kind: "invalid-timezone" };
  const monday = mondayOnOrBefore(requested);
  const bounds = weekBounds(monday, timeZone);
  if (!bounds) return { kind: "invalid-timezone" };

  const namedOffering = offeringId && isUuid(offeringId) ? section.offerings.find((row) => row.id === offeringId) ?? null : null;
  if (offeringId) {
    if (!namedOffering) return { kind: "hidden" };
    if (actor.role === "TEACHER" && !actor.assignedOfferingIds.includes(namedOffering.id)) return { kind: "hidden" };
    if (actor.role === "STUDENT" && !actor.enrolledOfferingIds.includes(namedOffering.id)) return { kind: "hidden" };
  }
  const teacherRows = section.offerings.filter((row) => row.active && actor.assignedOfferingIds.includes(row.id));
  if (actor.role === "TEACHER" && !namedOffering && teacherRows.length !== 1) return { kind: "choose-offering" };
  const soleDirectorOffering = actor.role === "CENTER_DIRECTOR" && !namedOffering && section.offerings.length === 1
    ? section.offerings[0]
    : null;
  const focus = namedOffering ?? (actor.role === "TEACHER" ? teacherRows[0] : soleDirectorOffering);
  const canManage = Boolean(focus?.active) && (
    actor.role === "CENTER_DIRECTOR" ||
    (actor.role === "TEACHER" && actor.assignedOfferingIds.includes(focus?.id ?? ""))
  );
  const courseSectionIds = section.course?.sections.map((row) => row.id) ?? [];
  const rows = await db.classSession.findMany({
    where: {
      sectionId: section.id,
      startsAt: { gte: bounds.start, lt: bounds.end },
      ...storedOfferingFilter(actor),
      ...(focus ? { offeringId: focus.id } : {}),
    },
    select: {
      id: true,
      title: true,
      startsAt: true,
      endsAt: true,
      deliveryMode: true,
      meetingUrl: true,
      status: true,
      linkedResourceId: true,
      offering: { select: { course: { select: { title: true } } } },
      linkedResource: {
        select: {
          id: true,
          title: true,
          resourceType: true,
          externalUrl: true,
          storageKey: true,
          sectionId: true,
          offeringId: true,
          courseId: true,
        },
      },
      attendanceRecords: { select: { id: true }, take: 1 },
      lessonProgress: { select: { id: true }, take: 1 },
    },
    orderBy: { startsAt: "asc" },
  });

  const sessions = rows.flatMap((row) => {
    const view = toSessionView({
      row,
      timeZone,
      canManage,
      viewerIsLearner: actor.role === "STUDENT",
      sectionId: section.id,
      courseId: focus?.courseId ?? section.courseId ?? "",
      subjectLabel: focus ? null : row.offering?.course.title ?? "No subject linked",
      centerId: section.centerId,
      courseSectionIds,
      sectionCourseId: section.courseId,
      activeOfferingCourseIds: section.offerings.filter((offering) => offering.active).map((offering) => offering.courseId),
      sectionOfferings: section.offerings.map((offering) => ({
        id: offering.id,
        courseId: offering.courseId,
        active: offering.active,
      })),
      actor,
    });
    return view ? [view] : [];
  });

  const linkCourseId = focus?.courseId ?? null;
  const resources = canManage && linkCourseId
    ? await db.resource.findMany({
        where: {
          AND: [
            { courseId: linkCourseId },
            resourceReadFilter(actor),
            {
              OR: [
                { offeringId: null, sectionId: null },
                ...(focus ? [{ offeringId: focus.id }] : []),
                { offeringId: null, sectionId: section.id },
              ],
            },
          ],
        },
        select: { id: true, title: true, resourceType: true },
        orderBy: { title: "asc" },
      })
    : [];

  const days = WEEKDAYS.map((weekday, index) => {
    const date = addCalendarDays(monday, index);
    return {
      weekday,
      label: weekdayLabel(weekday),
      dateLabel: formatShortDate(date),
      sessions: sessions.filter((session) => session.weekday === weekday),
    };
  });

  const sunday = addCalendarDays(monday, 6);
  return {
    kind: "ok",
    timetable: {
      sectionId: section.id,
      offeringId: focus?.id ?? null,
      sectionName: section.name,
      courseId: focus?.courseId ?? section.courseId ?? "",
      courseTitle: focus?.course.title ?? section.course?.title ?? (section.offerings.length === 1 ? section.offerings[0]?.course.title : null) ?? "No subject linked",
      timezone: timeZone,
      weekOf: formatCivilDate(monday),
      weekLabel: `${formatShortDate(monday)} to ${formatShortDate(sunday)}`,
      previousWeek: formatCivilDate(addCalendarDays(monday, -7)),
      nextWeek: formatCivilDate(addCalendarDays(monday, 7)),
      canManage,
      days,
      resources,
    },
  };
}

async function prepareWrite(
  actor: Actor,
  sectionId: string,
  input: TimetableInput,
  db: Db,
  offeringId: string | null = null,
): Promise<
  | {
      ok: true;
      section: NonNullable<Awaited<ReturnType<typeof loadSection>>>;
      value: Extract<ReturnType<typeof validateTimetableInput>, { ok: true }>["value"];
      startsAt: Date;
      endsAt: Date;
      offeringId: string;
    }
  | TimetableFailure
> {
  if (!actor.active) return denied();
  const section = await loadSection(sectionId, db);
  if (!section) return denied();
  const resolved = offeringId
    ? await authorizeOffering(actor, { offeringId, sectionId: section.id }, actor.role === "TEACHER" ? "teach" : "attend", db)
    : await resolveSectionOffering(section.id, db);
  if (!resolved.ok) {
    if ("code" in resolved && (resolved.code === "ambiguous" || resolved.code === "none")) return invalid(resolved.message);
    return "code" in resolved ? denied() : invalid(resolved.message);
  }
  // A retired subject keeps its old meetings. It does not receive a new one,
  // even when it is the only subject on the group.
  if (!resolved.offering.active) return invalid(OFFERING_INACTIVE);
  if (resolved.offering.centerId !== section.centerId) return denied();
  if (actor.role === "TEACHER" && !actor.assignedOfferingIds.includes(resolved.offering.id)) return denied();
  if (actor.role === "CENTER_DIRECTOR" && actor.centerId !== resolved.offering.centerId) return denied();
  if (actor.role !== "TEACHER" && actor.role !== "CENTER_DIRECTOR") return denied();
  const parsed = validateTimetableInput(input);
  if (!parsed.ok) return invalid(parsed.message);
  const linked = await assertLinkableResource(
    actor,
    section,
    { id: resolved.offering.id, courseId: resolved.offering.courseId },
    parsed.value.linkedResourceId,
    db,
  );
  if (!linked.ok) return linked;
  const instants = sessionInstants(parsed.value, section.center.timezone);
  if (!instants) return invalid("End time must be after the start time.");
  return { ok: true, section, value: parsed.value, offeringId: resolved.offering.id, ...instants };
}

export async function createTimetableSession(
  actor: Actor,
  sectionId: string,
  input: TimetableInput,
  db: Db = prisma,
  offeringId: string | null = null,
): Promise<{ ok: true; sessionId: string } | TimetableFailure> {
  const prepared = await prepareWrite(actor, sectionId, input, db, offeringId);
  if (!prepared.ok) return prepared;
  return db.$transaction(async (tx) => {
    const refusal = await refuseMeetingClash(tx, {
      sectionId: prepared.section.id,
      offeringId: prepared.offeringId,
      startsAt: prepared.startsAt,
      endsAt: prepared.endsAt,
      timeZone: prepared.section.center.timezone,
    });
    if (refusal) return invalid(refusal);
    const created = await tx.classSession.create({
      data: {
        sectionId: prepared.section.id,
        offeringId: prepared.offeringId,
        title: prepared.value.title,
        startsAt: prepared.startsAt,
        endsAt: prepared.endsAt,
        deliveryMode: prepared.value.deliveryMode,
        meetingUrl: prepared.value.meetingUrl,
        linkedResourceId: prepared.value.linkedResourceId,
        status: "SCHEDULED",
      },
      select: { id: true },
    });
    return { ok: true as const, sessionId: created.id };
  });
}

export async function updateTimetableSession(
  actor: Actor,
  sectionId: string,
  sessionId: string,
  input: TimetableInput & { status?: "SCHEDULED" | "CANCELLED" | null },
  db: Db = prisma,
): Promise<{ ok: true } | TimetableFailure> {
  if (!isUuid(sessionId)) return denied();
  // The saved class already names its subject. A group with two subjects must
  // not make the edit guess, and must not block a cancel.
  const stored = isUuid(sectionId)
    ? await db.classSession.findFirst({
        where: { id: sessionId, sectionId },
        select: { offeringId: true },
      })
    : null;
  const prepared = await prepareWrite(actor, sectionId, input, db, stored?.offeringId ?? null);
  if (!prepared.ok) return prepared;
  return db.$transaction(async (tx) => {
    // Lock the group and the subject first. A cancel that finishes while this
    // update is waiting must be the status we read, so a plain edit cannot
    // write the old SCHEDULED value back over it.
    await lockMeetings(tx, [
      { kind: "section", id: prepared.section.id },
      { kind: "offering", id: prepared.offeringId },
    ]);
    const existing = await tx.classSession.findFirst({
      where: { id: sessionId, sectionId: prepared.section.id },
      select: { id: true, status: true, offeringId: true },
    });
    if (!existing) return denied();
    const nextStatus: SessionStatus = input.status ?? existing.status;
    if (nextStatus !== "CANCELLED") {
      const offeringId = existing.offeringId ?? prepared.offeringId;
      const teacherIds = await teachersForMeeting(tx, offeringId, prepared.startsAt, prepared.section.center.timezone);
      await lockMeetings(tx, teacherIds.map((id) => ({ kind: "teacher", id })));
      const overlap = await findOverlap(tx, prepared.section.id, prepared.startsAt, prepared.endsAt, existing.id);
      if (overlap) return invalid(SECTION_OVERLAP);
      const sameSubject = await findOfferingOverlap(tx, offeringId, prepared.startsAt, prepared.endsAt, existing.id);
      if (sameSubject) return invalid(SECTION_OVERLAP);
      const teacherClash = await teacherIsBooked(tx, teacherIds, prepared.startsAt, prepared.endsAt, existing.id);
      if (teacherClash) return invalid(TEACHER_OVERLAP);
    }
    await tx.classSession.update({
      where: { id: existing.id },
      data: {
        title: prepared.value.title,
        startsAt: prepared.startsAt,
        endsAt: prepared.endsAt,
        deliveryMode: prepared.value.deliveryMode,
        meetingUrl: prepared.value.meetingUrl,
        linkedResourceId: prepared.value.linkedResourceId,
        status: nextStatus,
      },
    });
    return { ok: true as const };
  });
}

export async function deleteTimetableSession(
  actor: Actor,
  sectionId: string,
  sessionId: string,
  db: Db = prisma,
): Promise<{ ok: true } | TimetableFailure> {
  if (!actor.active || !isUuid(sessionId)) return denied();
  const section = await loadSection(sectionId, db);
  if (!section) return denied();
  const existing = await db.classSession.findFirst({
    where: { id: sessionId, sectionId: section.id },
    select: {
      id: true,
      offeringId: true,
      attendanceRecords: { select: { id: true }, take: 1 },
      lessonProgress: { select: { id: true }, take: 1 },
    },
  });
  if (!existing) return denied();
  const allowed = await offeringForStoredRow(
    actor,
    { offeringId: existing.offeringId, sectionId: section.id },
    "attend",
    db,
  );
  if (!allowed.ok) return denied();
  if (existing.attendanceRecords.length > 0 || existing.lessonProgress.length > 0) {
    return invalid("This class already has attendance, so it stays on record. Cancel it instead of deleting it.");
  }
  await db.classSession.delete({ where: { id: existing.id } });
  return { ok: true };
}

/// A class saved before a subject was linked has no offering id. It can be
/// shown only when that group now has exactly one offering, so the label is
/// that subject. Two offerings means the class is left off the learner's
/// week rather than assigned to the wrong subject.
async function singleOfferingBySection(
  actor: Actor,
  db: Db,
): Promise<Map<string, { courseId: string; courseTitle: string }>> {
  const single = new Map<string, { courseId: string; courseTitle: string }>();
  if (actor.role !== "STUDENT" || actor.enrolledSectionIds.length === 0) return single;
  const rows = await db.courseOffering.findMany({
    where: { sectionId: { in: actor.enrolledSectionIds } },
    select: {
      id: true,
      sectionId: true,
      active: true,
      courseId: true,
      course: { select: { title: true, centerId: true } },
      section: { select: { centerId: true } },
    },
  });
  const grouped = new Map<string, typeof rows>();
  for (const row of rows) {
    const list = grouped.get(row.sectionId) ?? [];
    list.push(row);
    grouped.set(row.sectionId, list);
  }
  for (const [sectionId, list] of grouped) {
    const only = list.length === 1 ? list[0] : null;
    if (!only || !only.active || !actor.enrolledOfferingIds.includes(only.id)) continue;
    if (only.course.centerId !== only.section.centerId || only.section.centerId !== actor.centerId) continue;
    single.set(sectionId, { courseId: only.courseId, courseTitle: only.course.title });
  }
  return single;
}

function learnerSessionWhere(
  actor: Actor,
  singleSections: string[],
  bounds: { start: Date; end: Date },
): Prisma.ClassSessionWhereInput {
  return {
    sectionId: { in: actor.enrolledSectionIds },
    status: { not: "CANCELLED" },
    startsAt: { gte: bounds.start, lt: bounds.end },
    section: { centerId: actor.centerId },
    OR: [
      { offeringId: { in: actor.enrolledOfferingIds } },
      ...(singleSections.length > 0 ? [{ offeringId: null, sectionId: { in: singleSections } }] : []),
    ],
  };
}

export async function listTodayClasses(actor: Actor, now = new Date(), db: Db = prisma): Promise<TodayResult> {
  if (!actor.active || actor.role !== "STUDENT" || !actor.learnerId || actor.enrolledSectionIds.length === 0) {
    return { ok: true, classes: [] };
  }
  const center = await db.center.findUnique({
    where: { id: actor.centerId },
    select: { timezone: true },
  });
  if (!center) return { ok: true, classes: [] };
  const today = localDateOfInstant(now, center.timezone);
  if (!today) return { ok: false, message: "The center clock setting needs a fix before today's classes can be shown." };
  const bounds = dayBounds(today, center.timezone);
  if (!bounds) return { ok: false, message: "The center clock setting needs a fix before today's classes can be shown." };

  const single = await singleOfferingBySection(actor, db);
  const rows = await db.classSession.findMany({
    where: learnerSessionWhere(actor, [...single.keys()], bounds),
    select: {
      id: true,
      title: true,
      startsAt: true,
      endsAt: true,
      deliveryMode: true,
      meetingUrl: true,
      status: true,
      linkedResourceId: true,
      linkedResource: {
        select: {
          id: true,
          title: true,
          resourceType: true,
          externalUrl: true,
          storageKey: true,
          sectionId: true,
          offeringId: true,
          courseId: true,
        },
      },
      attendanceRecords: { select: { id: true }, take: 1 },
      lessonProgress: { select: { id: true }, take: 1 },
      offering: { select: { course: { select: { title: true } } } },
      section: {
        select: {
          id: true,
          name: true,
          courseId: true,
          centerId: true,
          course: { select: { title: true, sections: { select: { id: true } } } },
          offerings: { where: { active: true }, select: { courseId: true } },
        },
      },
    },
    orderBy: { startsAt: "asc" },
  });

  const classes: TodayClass[] = [];
  for (const row of rows) {
    const view = toSessionView({
      row,
      timeZone: center.timezone,
      canManage: false,
      viewerIsLearner: true,
      sectionId: row.section.id,
      courseId: row.section.courseId ?? "",
      centerId: row.section.centerId,
      courseSectionIds: row.section.course?.sections.map((section) => section.id) ?? [],
      sectionCourseId: row.section.courseId,
      activeOfferingCourseIds: row.section.offerings.map((offering) => offering.courseId),
      actor,
    });
    if (!view) continue;
    const startTime = clockOfInstant(row.startsAt, center.timezone);
    const endTime = clockOfInstant(row.endsAt, center.timezone);
    if (!startTime || !endTime) continue;
    classes.push({
      id: view.id,
      title: view.title,
      startTime,
      endTime,
      courseTitle: row.offering?.course.title ?? single.get(row.section.id)?.courseTitle ?? "No subject linked",
      sectionName: row.section.name,
      sectionId: row.section.id,
      deliveryMode: view.deliveryMode,
      deliveryLabel: view.deliveryLabel,
      joinHref: view.joinHref,
      materialHref: view.materialHref,
      materialLabel: view.materialLabel,
      inPersonNote: view.inPersonNote,
    });
  }
  return { ok: true, classes };
}

export type LearnerWeekResult =
  | {
      ok: true;
      timeZone: string;
      weekOf: string;
      previousWeek: string;
      nextWeek: string;
      sessions: WeekBoardSession[];
    }
  | { ok: false; message: string };

const WEEK_CLOCK = "The center clock setting needs a fix before this week's classes can be shown.";

/// Classes for one learner across every section they are enrolled in.
/// This reads the same ClassSession rows as the section timetable. There is
/// no second weekly table. Cancelled classes are left out, matching today's
/// list, because the learner does not need to attend them. A staff account
/// gets the centre week and no classes, so this query cannot open someone
/// else's sections.
export async function listLearnerWeek(
  actor: Actor,
  weekOf: string | null,
  now = new Date(),
  db: Db = prisma,
): Promise<LearnerWeekResult> {
  if (!actor.active) return { ok: false, message: WEEK_CLOCK };
  const center = await db.center.findUnique({
    where: { id: actor.centerId },
    select: { timezone: true },
  });
  if (!center || !localDateOfInstant(now, center.timezone)) return { ok: false, message: WEEK_CLOCK };
  const today = localDateOfInstant(now, center.timezone);
  if (!today) return { ok: false, message: WEEK_CLOCK };
  const requested = weekOf ? parseIsoDate(weekOf) : null;
  const monday = mondayOnOrBefore(requested ?? today);
  const bounds = weekBounds(monday, center.timezone);
  if (!bounds) return { ok: false, message: WEEK_CLOCK };
  const week = formatCivilDate(monday);
  const previousWeek = formatCivilDate(addCalendarDays(monday, -7));
  const nextWeek = formatCivilDate(addCalendarDays(monday, 7));

  if (actor.role !== "STUDENT" || !actor.learnerId || actor.enrolledSectionIds.length === 0) {
    return { ok: true, timeZone: center.timezone, weekOf: week, previousWeek, nextWeek, sessions: [] };
  }

  const single = await singleOfferingBySection(actor, db);
  const rows = await db.classSession.findMany({
    where: learnerSessionWhere(actor, [...single.keys()], bounds),
    select: {
      id: true,
      startsAt: true,
      offering: { select: { course: { select: { id: true, title: true } } } },
      section: { select: { id: true, name: true } },
    },
    orderBy: { startsAt: "asc" },
  });

  const sessions: WeekBoardSession[] = [];
  for (const row of rows) {
    const courseId = row.offering?.course.id ?? single.get(row.section.id)?.courseId;
    const courseName = row.offering?.course.title ?? single.get(row.section.id)?.courseTitle;
    if (!courseId || !courseName) continue;
    const startTime = clockOfInstant(row.startsAt, center.timezone);
    const weekday = weekdayOfInstant(row.startsAt, center.timezone);
    if (!startTime || !weekday) continue;
    sessions.push({
      id: row.id,
      courseKey: courseId,
      courseName,
      startTime,
      weekday,
      detail: row.section.name,
    });
  }
  return { ok: true, timeZone: center.timezone, weekOf: week, previousWeek, nextWeek, sessions };
}
