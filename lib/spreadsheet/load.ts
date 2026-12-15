// Reads one subject the caller is already allowed to see, then builds the file.
// The select lists are the whitelist. Absence reasons, academic comments,
// phone numbers, age bands, and risk flags are not selected, so they cannot
// ride along in the download. Rows are not updated.

import "server-only";

import { Prisma } from "../../generated/prisma/client";
import type { Actor } from "../auth/permissions";
import { prisma } from "../db";
import { isAttendanceStatus } from "../lms/attendance";
import {
  addCalendarDays,
  displayTimeZone,
  formatCivilDate,
  localDateOfInstant,
  parseIsoDate,
  zonedDateTimeToUtc,
} from "../lms/timetable";
import { beginSpreadsheetExport, gateSpreadsheetExport, spreadsheetTarget, type SpreadsheetFailure } from "./access";
import {
  attendanceWindow,
  buildAttendanceFile,
  buildGradebookFile,
  buildRosterFile,
  type AttendanceMark,
  type SpreadsheetFile,
  type SpreadsheetKind,
} from "./build";

export type SpreadsheetOfferingChoice = {
  id: string;
  label: string;
};

export async function listSpreadsheetOfferings(actor: Actor): Promise<SpreadsheetOfferingChoice[]> {
  const began = beginSpreadsheetExport(actor);
  if (!began.ok) return [];
  if (actor.role === "TEACHER") {
    if (actor.assignedOfferingIds.length === 0) return [];
    const rows = await prisma.courseOffering.findMany({
      where: { id: { in: actor.assignedOfferingIds }, active: true, section: { centerId: actor.centerId } },
      orderBy: [{ course: { title: "asc" } }, { section: { name: "asc" } }],
      select: offeringChoice,
    });
    return rows.map(choiceLabel);
  }
  const rows = await prisma.courseOffering.findMany({
    where: { section: { centerId: actor.centerId } },
    orderBy: [{ active: "desc" }, { course: { title: "asc" } }, { section: { name: "asc" } }],
    select: offeringChoice,
  });
  return rows.map(choiceLabel);
}

export async function loadSpreadsheetFile(
  actor: Actor | null,
  kind: SpreadsheetKind,
  query: { offeringId: string; from: string | null; to: string | null },
): Promise<{ ok: true; file: SpreadsheetFile } | SpreadsheetFailure> {
  const began = beginSpreadsheetExport(actor);
  if (!began.ok || !actor) return began.ok ? { ok: false, status: 401, message: "Sign in required.", code: "signin" } : began;
  const target = spreadsheetTarget(actor, query.offeringId);
  if (!target.ok) return target;
  const offering = await prisma.courseOffering.findFirst({
    where: target.where,
    select: {
      id: true,
      active: true,
      course: { select: { title: true } },
      section: {
        select: {
          id: true,
          name: true,
          centerId: true,
          center: { select: { name: true, timezone: true } },
        },
      },
    },
  });
  const gate = gateSpreadsheetExport(
    actor,
    offering
      ? { id: offering.id, centerId: offering.section.centerId, active: offering.active }
      : null,
  );
  if (!gate.ok || !offering) return gate.ok ? { ok: false, status: 404, message: "That subject was not found.", code: "missing" } : gate;

  const names = {
    centerName: offering.section.center.name,
    groupName: offering.section.name,
    subjectTitle: offering.course.title,
    madeOn: centreToday(offering.section.center.timezone),
  };
  if (kind === "roster") {
    const enrollments = await prisma.enrollment.findMany({
      where: { sectionId: offering.section.id },
      orderBy: { learner: { learnerCode: "asc" } },
      select: { status: true, learner: { select: { learnerCode: true, displayName: true } } },
    });
    return {
      ok: true,
      file: buildRosterFile({
        ...names,
        learners: enrollments.map((enrollment) => ({
          learnerCode: enrollment.learner.learnerCode,
          displayName: enrollment.learner.displayName,
          status: enrollment.status,
        })),
      }),
    };
  }
  if (kind === "gradebook") {
    const [assignments, enrollments, marks] = await Promise.all([
      prisma.assignment.findMany({
        where: { offeringId: offering.id },
        orderBy: { title: "asc" },
        select: { id: true, title: true, maxPoints: true },
      }),
      prisma.enrollment.findMany({
        where: { sectionId: offering.section.id },
        select: { learner: { select: { id: true, learnerCode: true, displayName: true } } },
      }),
      prisma.gradeEntry.findMany({
        where: { assignment: { offeringId: offering.id } },
        select: {
          assignmentId: true,
          learnerId: true,
          points: true,
          learner: { select: { learnerCode: true, displayName: true } },
        },
      }),
    ]);
    return {
      ok: true,
      file: buildGradebookFile({
        ...names,
        assignments: assignments.map((assignment) => ({
          id: assignment.id,
          title: assignment.title,
          maxPoints: pointsText(assignment.maxPoints),
        })),
        learners: enrollments.map((enrollment) => enrollment.learner),
        marks: marks.map((mark) => ({
          assignmentId: mark.assignmentId,
          learnerId: mark.learnerId,
          learnerCode: mark.learner.learnerCode,
          displayName: mark.learner.displayName,
          points: pointsText(mark.points),
        })),
      }),
    };
  }

  const window = attendanceWindow(query.from, query.to);
  if (!window.ok) return window;
  const bounds = centreBounds(window.from, window.to, offering.section.center.timezone);
  if (!bounds) {
    return { ok: false, status: 400, message: "The date range could not be read for this centre.", code: "dates" };
  }
  const sessions = await prisma.classSession.findMany({
    where: { offeringId: offering.id, startsAt: { gte: bounds.start, lt: bounds.end } },
    orderBy: { startsAt: "asc" },
    select: { id: true, startsAt: true, status: true },
  });
  const records = await prisma.attendanceRecord.findMany({
    where: { sessionId: { in: sessions.map((session) => session.id) } },
    select: {
      sessionId: true,
      learnerId: true,
      status: true,
      receiptOrder: true,
      syncedAt: true,
      createdAt: true,
      clientEventId: true,
      learner: { select: { learnerCode: true, displayName: true } },
    },
  });
  const enrollments = await prisma.enrollment.findMany({
    where: { sectionId: offering.section.id },
    select: {
      status: true,
      enrolledOn: true,
      withdrawnOn: true,
      completedOn: true,
      learner: { select: { id: true, learnerCode: true, displayName: true } },
    },
  });
  const marksBySession = new Map<string, AttendanceMark[]>();
  for (const record of records) {
    if (!isAttendanceStatus(record.status)) continue;
    const list = marksBySession.get(record.sessionId) ?? [];
    list.push({
      learnerId: record.learnerId,
      learnerCode: record.learner.learnerCode,
      displayName: record.learner.displayName,
      status: record.status,
      receiptOrder: record.receiptOrder,
      syncedAt: record.syncedAt,
      createdAt: record.createdAt,
      clientEventId: record.clientEventId,
    });
    marksBySession.set(record.sessionId, list);
  }
  const zone = centreZone(offering.section.center.timezone);
  return {
    ok: true,
    file: buildAttendanceFile({
      ...names,
      from: window.from,
      to: window.to,
      learners: enrollments.map((enrollment) => ({
        id: enrollment.learner.id,
        learnerCode: enrollment.learner.learnerCode,
        displayName: enrollment.learner.displayName,
        enrolledOn: utcDay(enrollment.enrolledOn),
        status: enrollment.status,
        withdrawnOn: enrollment.withdrawnOn ? utcDay(enrollment.withdrawnOn) : null,
        completedOn: enrollment.completedOn ? utcDay(enrollment.completedOn) : null,
      })),
      sessions: sessions.flatMap((session) => {
        const sessionDate = localDateOfInstant(session.startsAt, zone);
        if (!sessionDate) return [];
        return [
          {
            sessionDate: formatCivilDate(sessionDate),
            cancelled: session.status === "CANCELLED",
            marks: marksBySession.get(session.id) ?? [],
          },
        ];
      }),
    }),
  };
}

const offeringChoice = {
  id: true,
  active: true,
  course: { select: { title: true } },
  section: { select: { name: true } },
} as const;

function choiceLabel(row: {
  id: string;
  active: boolean;
  course: { title: string };
  section: { name: string };
}): SpreadsheetOfferingChoice {
  const label = `${row.course.title} — ${row.section.name}`;
  return { id: row.id, label: row.active ? label : `${label} (closed)` };
}

function pointsText(value: Prisma.Decimal | string | number): string {
  return new Prisma.Decimal(value).toFixed(2);
}

function utcDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function centreZone(timeZone: string): string {
  return displayTimeZone(timeZone) ?? "UTC";
}

function centreToday(timeZone: string): string {
  const zone = centreZone(timeZone);
  const local = localDateOfInstant(new Date(), zone);
  return local ? formatCivilDate(local) : new Date().toISOString().slice(0, 10);
}

function centreBounds(from: string, to: string, timeZone: string): { start: Date; end: Date } | null {
  const zone = centreZone(timeZone);
  const startDay = parseIsoDate(from);
  const endDay = parseIsoDate(to);
  if (!startDay || !endDay) return null;
  const start = zonedDateTimeToUtc({ ...startDay, hour: 0, minute: 0 }, zone);
  const end = zonedDateTimeToUtc({ ...addCalendarDays(endDay, 1), hour: 0, minute: 0 }, zone);
  if (!start || !end) return null;
  return { start, end };
}
