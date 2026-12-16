// Parent reads start from the signed-in account and an active guardian link.
// This file does not query ProgressNote, ProgressNoteVersion, RiskFlag,
// HandoffReport, or TransitionProfile. Those stay on the staff screens.
import { cache } from "react";
import { Prisma } from "../../generated/prisma/client";
import { canOpenParentHome, type Actor } from "../auth/permissions";
import { prisma } from "../db";
import { compareAttendanceOrder, type AttendanceOrder } from "../lms/attendance";
import { serverFileStatus } from "../lms/gradebook";
import { clockOfInstant, isUuid, localDateOfInstant, zonedDateTimeToUtc } from "../lms/timetable";
import { chooseNextMeeting, classDayBucket, familyWorkItems, formatFamilyClock, formatFamilyDate, formatFamilyMonth, formatFamilyRange, partitionFamilyWork } from "../lms/parent-view";
import type { Locale } from "../i18n/locale";
import { writeAuditEvent } from "./audit";
import { guardianStoreMissing } from "./guardians";

const HIDDEN = { kind: "hidden" } as const;

type AgeBandName =
  | "UNDER_6"
  | "AGE_6_8"
  | "AGE_9_11"
  | "AGE_12_14"
  | "AGE_15_17"
  | "AGE_18_24"
  | "AGE_25_PLUS";

export type ParentNextClass = {
  subject: string;
  dateLabel: string;
  timeLabel: string;
  group: string;
};

export type ParentChildCard = {
  linkId: string;
  displayName: string;
  learnerCode: string;
  ageBand: AgeBandName;
  groups: string[];
  subjects: string[];
  /// The next scheduled class, when one exists. The homepage shows this
  /// instead of a list of groups or subjects.
  nextClass: ParentNextClass | null;
  /// Display counts already allowed on the child page. They are not a rate.
  homeworkTotal: number;
  homeworkHandedIn: number;
  waitingCount: number;
};

export type ParentAttendanceRow = {
  sessionId: string;
  when: string;
  dateLabel: string;
  /// "Dec 2026". Older rows are grouped by this. It is not a class total.
  monthLabel: string;
  subject: string;
  group: string;
  status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
};

export type ParentGradeRow = {
  assignmentId: string;
  title: string;
  subject: string;
  maxPoints: string;
  /// graded shows settled points. ungraded has no mark yet.
  /// unavailable means the mark is not safe to show.
  state: "graded" | "ungraded" | "unavailable";
  points: string | null;
};

export type ParentHomeworkRow = {
  assignmentId: string;
  title: string;
  dueLabel: string | null;
  received: boolean;
};

export type ParentClassRow = {
  sessionId: string;
  when: string;
  dateLabel: string;
  timeLabel: string;
  subject: string;
  group: string;
};

export type ParentChildPage = {
  kind: "ok";
  linkId: string;
  displayName: string;
  learnerCode: string;
  ageBand: AgeBandName;
  groups: string[];
  subjects: string[];
  attendance: ParentAttendanceRow[];
  grades: ParentGradeRow[];
  homework: ParentHomeworkRow[];
  classes: ParentClassRow[];
};

type ChildContext = {
  linkId: string;
  learnerId: string;
  centerId: string;
  timeZone: string;
  displayName: string;
  learnerCode: string;
  ageBand: AgeBandName;
  groups: string[];
  subjects: string[];
  sectionIds: string[];
};

function pointsText(value: Prisma.Decimal | string | number): string {
  return new Prisma.Decimal(value).toFixed(2);
}

function whenLabel(instant: Date, timeZone: string, locale: Locale): string {
  const day = localDateOfInstant(instant, timeZone);
  const clock = clockOfInstant(instant, timeZone);
  if (!day || !clock) return instant.toISOString();
  return `${formatFamilyDate(day, locale)}, ${formatFamilyClock(clock, locale)}`;
}

function meetingLabels(startsAt: Date, endsAt: Date, timeZone: string, now: Date, locale: Locale) {
  const day = localDateOfInstant(startsAt, timeZone);
  const start = clockOfInstant(startsAt, timeZone);
  const end = clockOfInstant(endsAt, timeZone);
  const friendly = day ? formatFamilyDate(day, locale) : startsAt.toISOString();
  const bucket = classDayBucket(startsAt, endsAt, timeZone, now);
  return {
    dateLabel: friendly,
    monthLabel: day ? formatFamilyMonth(day, locale) : "",
    timeLabel: formatFamilyRange(start ?? "", end ?? "", locale),
    startLabel: start ? formatFamilyClock(start, locale) : "",
    when: bucket,
  };
}

async function activeChild(actor: Actor, linkId: string): Promise<ChildContext | null> {
  if (!canOpenParentHome(actor) || !isUuid(linkId)) return null;
  const link = await prisma.guardianLink.findFirst({
    where: {
      id: linkId,
      guardianUserId: actor.id,
      centerId: actor.centerId,
      revokedAt: null,
      guardian: { active: true, role: "PARENT", centerId: actor.centerId },
      learner: { centerId: actor.centerId },
    },
    select: {
      id: true,
      learnerId: true,
      centerId: true,
      center: { select: { timezone: true } },
      learner: {
        select: {
          displayName: true,
          learnerCode: true,
          ageBand: true,
          enrollments: {
            where: { status: "ACTIVE" },
            select: {
              section: {
                select: {
                  id: true,
                  name: true,
                  centerId: true,
                  offerings: {
                    where: { active: true },
                    select: { course: { select: { title: true } } },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!link || link.centerId !== actor.centerId) return null;
  const groups: string[] = [];
  const subjects: string[] = [];
  const sectionIds: string[] = [];
  for (const enrollment of link.learner.enrollments) {
    if (enrollment.section.centerId !== actor.centerId) continue;
    sectionIds.push(enrollment.section.id);
    groups.push(enrollment.section.name);
    for (const offering of enrollment.section.offerings) subjects.push(offering.course.title);
  }
  return {
    linkId: link.id,
    learnerId: link.learnerId,
    centerId: link.centerId,
    timeZone: link.center.timezone,
    displayName: link.learner.displayName,
    learnerCode: link.learner.learnerCode,
    ageBand: link.learner.ageBand,
    groups,
    subjects,
    sectionIds,
  };
}

type NextMeeting = ParentNextClass & { sectionId: string; startsAt: Date; endsAt: Date };

function earliestClass(sectionIds: string[], meetings: NextMeeting[], now: Date): ParentNextClass | null {
  const allowed = new Set(sectionIds);
  const best = chooseNextMeeting(
    meetings.filter((meeting) => allowed.has(meeting.sectionId)),
    now,
  );
  if (!best) return null;
  return { subject: best.subject, dateLabel: best.dateLabel, timeLabel: best.timeLabel, group: best.group };
}

/// Every scheduled class for these groups whose end is still ahead.
/// The homepage then keeps the earliest of those. Ended classes are not
/// candidates, including one that started earlier today. The clock is read
/// here, after the page has waited for the real request, so a prerender
/// cannot freeze "now" in the morning.
async function nextClassBySection(centerId: string, timeZone: string, sectionIds: string[], now: Date, locale: Locale): Promise<NextMeeting[]> {
  const unique = [...new Set(sectionIds)];
  if (unique.length === 0) return [];
  const rows = await prisma.classSession.findMany({
    where: {
      status: "SCHEDULED",
      endsAt: { gt: now },
      sectionId: { in: unique },
      section: { centerId },
    },
    orderBy: { startsAt: "asc" },
    select: {
      sectionId: true,
      startsAt: true,
      endsAt: true,
      section: { select: { name: true } },
      offering: { select: { course: { select: { title: true } } } },
    },
  });
  const meetings: NextMeeting[] = [];
  for (const row of rows) {
    if (row.endsAt.getTime() <= now.getTime()) continue;
    const labels = meetingLabels(row.startsAt, row.endsAt, timeZone, now, locale);
    if (!labels.when || labels.when === "earlier") continue;
    meetings.push({
      sectionId: row.sectionId,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      subject: row.offering?.course.title ?? row.section.name,
      dateLabel: labels.when === "today" || labels.when === "tomorrow" ? labels.when : labels.dateLabel,
      timeLabel: labels.startLabel,
      group: row.section.name,
    });
  }
  return meetings;
}

type WorkCounts = { homeworkTotal: number; homeworkHandedIn: number; waitingCount: number };

/// Same assignments the child page may show. Counts stay inside the parent's
/// centre and active enrolments. A missing file is "not handed in" only for
/// digital homework. It is not guessed from the title.
async function workCounts(centerId: string, learnerIds: string[]): Promise<Map<string, WorkCounts>> {
  const counts = new Map<string, WorkCounts>();
  const unique = [...new Set(learnerIds)];
  if (unique.length === 0) return counts;
  const assignments = await prisma.assignment.findMany({
    where: {
      section: {
        centerId,
        enrollments: { some: { learnerId: { in: unique }, status: "ACTIVE" } },
      },
    },
    select: {
      id: true,
      title: true,
      kind: true,
      maxPoints: true,
      section: {
        select: {
          name: true,
          enrollments: {
            where: { learnerId: { in: unique }, status: "ACTIVE" },
            select: { learnerId: true },
          },
          offerings: { where: { active: true }, select: { course: { select: { title: true } } } },
        },
      },
      gradeEntries: {
        where: { learnerId: { in: unique } },
        select: { id: true, learnerId: true, points: true },
      },
      submissions: {
        where: { learnerId: { in: unique } },
        orderBy: { updatedAt: "desc" },
        select: { learnerId: true, uploadState: true },
      },
    },
  });
  const gradeIds = assignments.flatMap((assignment) => assignment.gradeEntries.map((grade) => grade.id));
  const open = gradeIds.length
    ? await prisma.syncConflict.findMany({
        where: { state: "OPEN", gradeEntryId: { in: gradeIds } },
        select: { gradeEntryId: true },
      })
    : [];
  const openIds = new Set(open.map((row) => row.gradeEntryId).filter((id): id is string => id !== null));
  const byLearner = new Map<string, ReturnType<typeof familyWorkItems>>();
  for (const learnerId of unique) byLearner.set(learnerId, []);
  for (const assignment of assignments) {
    const subject = assignment.section.offerings[0]?.course.title ?? assignment.section.name;
    const homework = assignment.kind === "DIGITAL" || assignment.kind === "BOTH";
    for (const enrollment of assignment.section.enrollments) {
      const grade = assignment.gradeEntries.find((entry) => entry.learnerId === enrollment.learnerId) ?? null;
      const submission = assignment.submissions.find((entry) => entry.learnerId === enrollment.learnerId) ?? null;
      const state = !grade ? "ungraded" : openIds.has(grade.id) ? "unavailable" : "graded";
      const items = byLearner.get(enrollment.learnerId);
      if (!items) continue;
      items.push(
        ...familyWorkItems(
          [
            {
              assignmentId: assignment.id,
              title: assignment.title,
              subject,
              maxPoints: pointsText(assignment.maxPoints),
              state,
              points: grade && state === "graded" ? pointsText(grade.points) : null,
            },
          ],
          homework
            ? [
                {
                  assignmentId: assignment.id,
                  title: assignment.title,
                  dueLabel: null,
                  received: serverFileStatus(submission?.uploadState ?? null) === "submitted",
                },
              ]
            : [],
        ),
      );
    }
  }
  for (const [learnerId, items] of byLearner) {
    const groups = partitionFamilyWork(items);
    counts.set(learnerId, {
      homeworkTotal: items.filter((item) => item.handedIn !== null).length,
      homeworkHandedIn: items.filter((item) => item.handedIn === true).length,
      waitingCount: groups.waiting.length,
    });
  }
  return counts;
}

export async function listParentChildren(actor: Actor, locale: Locale = "en"): Promise<ParentChildCard[] | null> {
  if (!canOpenParentHome(actor)) return null;
  try {
    const links = await prisma.guardianLink.findMany({
    where: {
      guardianUserId: actor.id,
      centerId: actor.centerId,
      revokedAt: null,
      guardian: { active: true, role: "PARENT" },
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      learner: {
        select: {
          id: true,
          displayName: true,
          learnerCode: true,
          ageBand: true,
          centerId: true,
          enrollments: {
            where: { status: "ACTIVE" },
            select: {
              section: {
                select: {
                  id: true,
                  name: true,
                  centerId: true,
                  offerings: { where: { active: true }, select: { course: { select: { title: true } } } },
                },
              },
            },
          },
        },
      },
      center: { select: { timezone: true } },
    },
  });
  const timeZone = links[0]?.center.timezone ?? "UTC";
  const drafts = links.flatMap((link) => {
    if (link.learner.centerId !== actor.centerId) return [];
    const groups: string[] = [];
    const subjects: string[] = [];
    const sectionIds: string[] = [];
    for (const enrollment of link.learner.enrollments) {
      if (enrollment.section.centerId !== actor.centerId) continue;
      sectionIds.push(enrollment.section.id);
      groups.push(enrollment.section.name);
      for (const offering of enrollment.section.offerings) subjects.push(offering.course.title);
    }
    return [
      {
        linkId: link.id,
        learnerId: link.learner.id,
        displayName: link.learner.displayName,
        learnerCode: link.learner.learnerCode,
        ageBand: link.learner.ageBand,
        groups,
        subjects,
        sectionIds,
      },
    ];
  });
  const now = new Date();
  const nextBySection = await nextClassBySection(
    actor.centerId,
    timeZone,
    drafts.flatMap((child) => child.sectionIds),
    now,
    locale,
  );
  const counts = await workCounts(actor.centerId, drafts.map((child) => child.learnerId));
  return drafts.map((child) => ({
    linkId: child.linkId,
    displayName: child.displayName,
    learnerCode: child.learnerCode,
    ageBand: child.ageBand,
    groups: child.groups,
    subjects: child.subjects,
    nextClass: earliestClass(child.sectionIds, nextBySection, now),
    homeworkTotal: counts.get(child.learnerId)?.homeworkTotal ?? 0,
    homeworkHandedIn: counts.get(child.learnerId)?.homeworkHandedIn ?? 0,
    waitingCount: counts.get(child.learnerId)?.waitingCount ?? 0,
  }));
  } catch (error) {
    if (guardianStoreMissing(error)) return [];
    throw error;
  }
}

async function readParentChildOnce(actor: Actor, linkId: string, locale: Locale = "en"): Promise<ParentChildPage | typeof HIDDEN> {
  let child: ChildContext | null;
  try {
    child = await activeChild(actor, linkId);
  } catch (error) {
    if (guardianStoreMissing(error)) return HIDDEN;
    throw error;
  }
  if (!child) return HIDDEN;
  try {
    await prisma.$transaction(async (tx) => {
      await writeAuditEvent(tx, {
        actor,
        action: "VIEW",
        entityType: "GUARDIAN_LINK",
        entityId: child.linkId,
        metadata: { source: "guardian-view" },
      });
    });
  } catch {
    return HIDDEN;
  }

  const now = new Date();
  const [attendance, grades, homework, classes] = await Promise.all([
    attendanceFor(child, now, locale),
    gradesFor(child),
    homeworkFor(child, locale),
    classesFor(child, now, locale),
  ]);
  return {
    kind: "ok",
    linkId: child.linkId,
    displayName: child.displayName,
    learnerCode: child.learnerCode,
    ageBand: child.ageBand,
    groups: child.groups,
    subjects: child.subjects,
    attendance,
    grades,
    homework,
    classes,
  };
}

/// One server render can run this page twice in development. React keeps one
/// result for the same parent and link during that request, so the view is
/// recorded once. A later request, including a refresh, is a separate visit.
export const readParentChild = cache(readParentChildOnce);

async function attendanceFor(child: ChildContext, now: Date, locale: Locale): Promise<ParentAttendanceRow[]> {
  // These rows are marks that were saved. A scheduled class with no row is
  // not counted, and it is not treated as an absence.
  const rows = await prisma.attendanceRecord.findMany({
    where: {
      learnerId: child.learnerId,
      session: { section: { centerId: child.centerId } },
    },
    select: {
      sessionId: true,
      status: true,
      receiptOrder: true,
      syncedAt: true,
      createdAt: true,
      clientEventId: true,
      session: {
        select: {
          startsAt: true,
          section: { select: { name: true } },
          offering: { select: { course: { select: { title: true } } } },
        },
      },
    },
  });
  const latest = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    const previous = latest.get(row.sessionId);
    if (!previous || compareAttendanceOrder(orderOf(row), orderOf(previous)) > 0) latest.set(row.sessionId, row);
  }
  return [...latest.values()]
    .sort((left, right) => right.session.startsAt.getTime() - left.session.startsAt.getTime())
    .map((row) => {
      const labels = meetingLabels(row.session.startsAt, row.session.startsAt, child.timeZone, now, locale);
      return {
        sessionId: row.sessionId,
        when: labels.dateLabel,
        dateLabel: labels.dateLabel,
        monthLabel: labels.monthLabel,
        subject: row.session.offering?.course.title ?? row.session.section.name,
        group: row.session.section.name,
        status: row.status,
      };
    });
}

function orderOf(row: {
  receiptOrder: bigint | null;
  syncedAt: Date;
  createdAt: Date;
  clientEventId: string;
}): AttendanceOrder {
  return row;
}

async function gradesFor(child: ChildContext): Promise<ParentGradeRow[]> {
  // Assignments this learner is enrolled for, in this centre only.
  // The comment on a mark stays in the database and is not selected.
  const assignments = await prisma.assignment.findMany({
    where: {
      section: {
        centerId: child.centerId,
        enrollments: { some: { learnerId: child.learnerId, status: "ACTIVE" } },
      },
    },
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      maxPoints: true,
      offering: { select: { course: { select: { title: true } } } },
      section: { select: { name: true } },
      gradeEntries: {
        where: { learnerId: child.learnerId },
        select: { id: true, points: true },
      },
    },
  });
  const ids = assignments.flatMap((assignment) => assignment.gradeEntries.map((grade) => grade.id));
  const open = ids.length
    ? await prisma.syncConflict.findMany({
        where: { state: "OPEN", gradeEntryId: { in: ids } },
        select: { gradeEntryId: true },
      })
    : [];
  const openIds = new Set(open.map((row) => row.gradeEntryId).filter((id): id is string => id !== null));
  return assignments.map((assignment) => {
    const grade = assignment.gradeEntries[0] ?? null;
    const subject = assignment.offering?.course.title ?? assignment.section.name;
    const maxPoints = pointsText(assignment.maxPoints);
    if (!grade) {
      return { assignmentId: assignment.id, title: assignment.title, subject, maxPoints, state: "ungraded", points: null };
    }
    if (openIds.has(grade.id)) {
      return { assignmentId: assignment.id, title: assignment.title, subject, maxPoints, state: "unavailable", points: null };
    }
    return {
      assignmentId: assignment.id,
      title: assignment.title,
      subject,
      maxPoints,
      state: "graded",
      points: pointsText(grade.points),
    };
  });
}

async function homeworkFor(child: ChildContext, locale: Locale): Promise<ParentHomeworkRow[]> {
  const rows = await prisma.assignment.findMany({
    where: {
      kind: { in: ["DIGITAL", "BOTH"] },
      section: { centerId: child.centerId, id: { in: child.sectionIds } },
    },
    orderBy: [{ dueAt: "asc" }, { title: "asc" }],
    select: {
      id: true,
      title: true,
      dueAt: true,
      submissions: {
        where: { learnerId: child.learnerId },
        orderBy: { updatedAt: "desc" },
        take: 1,
        select: { uploadState: true },
      },
    },
  });
  return rows.map((row) => ({
    assignmentId: row.id,
    title: row.title,
    dueLabel: row.dueAt ? whenLabel(row.dueAt, child.timeZone, locale) : null,
    received: serverFileStatus(row.submissions[0]?.uploadState ?? null) === "submitted",
  }));
}

async function classesFor(child: ChildContext, now: Date, locale: Locale): Promise<ParentClassRow[]> {
  const today = localDateOfInstant(now, child.timeZone);
  const dayStart = today ? zonedDateTimeToUtc({ ...today, hour: 0, minute: 0 }, child.timeZone) : now;
  const rows = await prisma.classSession.findMany({
    where: {
      status: "SCHEDULED",
      section: { centerId: child.centerId, id: { in: child.sectionIds } },
      OR: [
        { startsAt: { gte: dayStart ?? now } },
        { endsAt: { gt: now }, startsAt: { lt: dayStart ?? now } },
      ],
    },
    orderBy: { startsAt: "asc" },
    take: 20,
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      section: { select: { name: true } },
      offering: { select: { course: { select: { title: true } } } },
    },
  });
  return rows.flatMap((row) => {
    const labels = meetingLabels(row.startsAt, row.endsAt, child.timeZone, now, locale);
    if (!labels.when) return [];
    return [
      {
        sessionId: row.id,
        when: labels.when,
        dateLabel: labels.dateLabel,
        timeLabel: labels.timeLabel,
        subject: row.offering?.course.title ?? row.section.name,
        group: row.section.name,
      },
    ];
  });
}
