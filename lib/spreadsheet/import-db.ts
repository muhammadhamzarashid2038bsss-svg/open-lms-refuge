// Loads the centre the signed-in person already belongs to, then plans or
// applies an import. Preview only reads. The uploaded file is not trusted for
// a centre id, a teacher id, or a record id. Grade files are refused before
// any query, because a mark has to go through the gradebook.

import "server-only";

import { canOpenSpreadsheetTools, type Actor } from "../auth/permissions";
import { prisma } from "../db";
import { compareAttendanceOrder, WEB_KIOSK_DEVICE_LABEL } from "../lms/attendance";
import { parseCsv, MAX_IMPORT_BYTES } from "./parse-csv";
import { formatCivilDate, localDateOfInstant, displayTimeZone } from "../lms/timetable";
import { canImportAttendance, canImportRoster, gateSpreadsheetExport, spreadsheetTarget } from "./access";
import { applyAttendanceRows, applyRosterRows, ImportAbort } from "./import-apply";
import { GRADEBOOK_IMPORT_BLOCK } from "./import-messages";
import {
  planAttendanceImport,
  planCounts,
  planRosterImport,
  type AttendancePlan,
  type ImportPreview,
  type RosterPlan,
} from "./import-plan";

type ImportResult = { ok: true; view: ImportPreview } | { ok: false; status: number; message: string };

export async function previewSpreadsheetImport(
  actor: Actor | null,
  input: { kind: string; offeringId: string; csv: string },
): Promise<ImportResult> {
  const planned = await buildPlan(actor, input);
  if (!planned.ok) return planned;
  return { ok: true, view: viewOf(planned.plan, 0, false, null) };
}

export async function commitSpreadsheetImport(
  actor: Actor | null,
  input: { kind: string; offeringId: string; csv: string; confirm: string },
): Promise<ImportResult> {
  if (input.confirm !== "yes") {
    return { ok: false, status: 400, message: "Confirm the preview before importing. Nothing was saved." };
  }
  const planned = await buildPlan(actor, input);
  if (!planned.ok) return planned;
  if (!actor) return { ok: false, status: 401, message: "Sign in required." };
  try {
    let created = 0;
    if (planned.plan.kind === "roster") {
      const plan = planned.plan;
      created = await prisma.$transaction((tx) => applyRosterRows(plan.creates, rosterWrite(tx), actor.centerId, utcToday()));
    } else {
      const plan = planned.plan;
      created = await prisma.$transaction((tx) => applyAttendanceRows(plan.creates, attendanceWrite(tx), actor, new Date()));
    }
    return { ok: true, view: viewOf(planned.plan, created, false, null) };
  } catch (error) {
    if (error instanceof ImportAbort) {
      return { ok: true, view: viewOf(planned.plan, 0, true, error.message) };
    }
    throw error;
  }
}

async function buildPlan(
  actor: Actor | null,
  input: { kind: string; offeringId: string; csv: string },
): Promise<{ ok: true; plan: RosterPlan | AttendancePlan } | { ok: false; status: number; message: string }> {
  if (!actor) return { ok: false, status: 401, message: "Sign in required." };
  if (!canOpenSpreadsheetTools(actor)) return { ok: false, status: 403, message: "You cannot import a spreadsheet." };
  if (Buffer.byteLength(input.csv) > MAX_IMPORT_BYTES) {
    return { ok: false, status: 400, message: "The file is too large. Split it into a smaller sheet." };
  }
  if (input.kind === "gradebook") return { ok: false, status: 403, message: GRADEBOOK_IMPORT_BLOCK };
  if (input.kind === "roster") {
    if (!canImportRoster(actor)) {
      return {
        ok: false,
        status: 403,
        message: "A teacher cannot change who is in a group. The centre director can import a roster.",
      };
    }
    const groups = await prisma.section.findMany({
      where: { centerId: actor.centerId },
      select: {
        id: true,
        name: true,
        offerings: { select: { course: { select: { title: true } } } },
      },
    });
    const tableCodes = codesIn(input.csv, "learner_code");
    const learners = await prisma.learnerProfile.findMany({
      where: { centerId: actor.centerId, learnerCode: { in: tableCodes } },
      select: {
        id: true,
        learnerCode: true,
        displayName: true,
        enrollments: { select: { sectionId: true, status: true } },
      },
    });
    const planned = planRosterImport(
      input.csv,
      groups.map((group) => ({
        sectionId: group.id,
        name: group.name,
        subjects: group.offerings.map((offering) => offering.course.title),
      })),
      learners.map((learner) => ({
        learnerId: learner.id,
        learnerCode: learner.learnerCode,
        displayName: learner.displayName,
        enrollments: learner.enrollments,
      })),
    );
    if (!planned.ok) return { ok: false, status: 400, message: planned.message };
    return planned;
  }
  if (input.kind !== "attendance") return { ok: false, status: 404, message: "That import was not found." };
  const target = spreadsheetTarget(actor, input.offeringId);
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
          center: { select: { timezone: true } },
        },
      },
    },
  });
  const gate = gateSpreadsheetExport(
    actor,
    offering ? { id: offering.id, centerId: offering.section.centerId, active: offering.active } : null,
  );
  if (!gate.ok || !offering) return gate.ok ? { ok: false, status: 404, message: "That subject was not found." } : gate;
  if (!canImportAttendance(actor, { id: offering.id, centerId: offering.section.centerId, active: offering.active })) {
    return { ok: false, status: 403, message: "You cannot import attendance for this subject." };
  }
  const zone = displayTimeZone(offering.section.center.timezone) ?? "UTC";
  const sessions = await prisma.classSession.findMany({
    where: { offeringId: offering.id },
    select: { id: true, startsAt: true, status: true },
  });
  const sessionFacts = sessions.flatMap((session) => {
    const local = localDateOfInstant(session.startsAt, zone);
    if (!local) return [];
    return [{ id: session.id, sessionDate: formatCivilDate(local), cancelled: session.status === "CANCELLED" }];
  });
  const enrollments = await prisma.enrollment.findMany({
    where: { sectionId: offering.section.id, status: "ACTIVE" },
    select: { learner: { select: { id: true, learnerCode: true, displayName: true } } },
  });
  const marks = await latestMarks(sessionFacts.map((session) => session.id));
  const planned = planAttendanceImport(
    input.csv,
    { groupName: offering.section.name, subjectTitle: offering.course.title },
    sessionFacts,
    enrollments.map((enrollment) => ({
      learnerId: enrollment.learner.id,
      learnerCode: enrollment.learner.learnerCode,
      displayName: enrollment.learner.displayName,
    })),
    marks,
  );
  if (!planned.ok) return { ok: false, status: 400, message: planned.message };
  return planned;
}

async function latestMarks(sessionIds: string[]): Promise<{ sessionId: string; learnerId: string; status: string }[]> {
  if (sessionIds.length === 0) return [];
  const records = await prisma.attendanceRecord.findMany({
    where: { sessionId: { in: sessionIds } },
    select: {
      sessionId: true,
      learnerId: true,
      status: true,
      receiptOrder: true,
      syncedAt: true,
      createdAt: true,
      clientEventId: true,
    },
  });
  const grouped = new Map<string, typeof records>();
  for (const record of records) {
    const key = `${record.sessionId}:${record.learnerId}`;
    const list = grouped.get(key) ?? [];
    list.push(record);
    grouped.set(key, list);
  }
  const latest: { sessionId: string; learnerId: string; status: string }[] = [];
  for (const list of grouped.values()) {
    const ordered = [...list].sort(compareAttendanceOrder);
    const current = ordered[ordered.length - 1];
    if (!current) continue;
    latest.push({ sessionId: current.sessionId, learnerId: current.learnerId, status: current.status });
  }
  return latest;
}

function rosterWrite(tx: Pick<typeof prisma, "learnerProfile" | "enrollment">) {
  return {
    learner: (learnerId: string) =>
      tx.learnerProfile.findUnique({ where: { id: learnerId }, select: { centerId: true, displayName: true } }),
    enrollment: (sectionId: string, learnerId: string) =>
      tx.enrollment.findUnique({
        where: { sectionId_learnerId: { sectionId, learnerId } },
        select: { id: true, status: true },
      }),
    createEnrollment: async (input: { sectionId: string; learnerId: string; enrolledOn: Date }) => {
      await tx.enrollment.create({
        data: { sectionId: input.sectionId, learnerId: input.learnerId, status: "ACTIVE", enrolledOn: input.enrolledOn },
      });
    },
    activateEnrollment: async (id: string, enrolledOn: Date) => {
      await tx.enrollment.update({
        where: { id },
        data: { status: "ACTIVE", enrolledOn, withdrawnOn: null, completedOn: null },
      });
    },
    withdrawEnrollment: async (id: string, withdrawnOn: Date) => {
      await tx.enrollment.update({
        where: { id },
        data: { status: "WITHDRAWN", withdrawnOn, completedOn: null },
      });
    },
  };
}

function attendanceWrite(tx: Pick<typeof prisma, "attendanceRecord" | "device">) {
  return {
    latestStatus: async (sessionId: string, learnerId: string) => {
      const records = await tx.attendanceRecord.findMany({
        where: { sessionId, learnerId },
        select: { status: true, receiptOrder: true, syncedAt: true, createdAt: true, clientEventId: true },
      });
      const ordered = [...records].sort(compareAttendanceOrder);
      return ordered[ordered.length - 1]?.status ?? null;
    },
    ensureDevice: async (centerId: string, actorId: string, now: Date) => {
      const existing = await tx.device.findFirst({
        where: { centerId, registeredById: actorId, label: WEB_KIOSK_DEVICE_LABEL },
        select: { id: true },
      });
      if (existing) {
        await tx.device.update({ where: { id: existing.id }, data: { lastSeenAt: now } });
        return existing.id;
      }
      const created = await tx.device.create({
        data: { id: crypto.randomUUID(), centerId, label: WEB_KIOSK_DEVICE_LABEL, registeredById: actorId, lastSeenAt: now },
        select: { id: true },
      });
      return created.id;
    },
    insertMarks: async (
      marks: {
        clientEventId: string;
        learnerId: string;
        sessionId: string;
        status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
        deviceId: string;
        recordedById: string;
        recordedAt: Date;
      }[],
    ) => {
      await tx.attendanceRecord.createMany({
        data: marks.map((mark) => ({
          clientEventId: mark.clientEventId,
          learnerId: mark.learnerId,
          sessionId: mark.sessionId,
          status: mark.status,
          reasonCode: null,
          deviceId: mark.deviceId,
          recordedById: mark.recordedById,
          recordedAt: mark.recordedAt,
          syncedAt: mark.recordedAt,
          createdOffline: false,
          correctsRecordId: null,
        })),
      });
    },
  };
}

function viewOf(plan: RosterPlan | AttendancePlan, created: number, rolledBack: boolean, message: string | null): ImportPreview {
  return { kind: plan.kind, rows: plan.rows, counts: planCounts(plan.rows), created, rolledBack, message };
}

function codesIn(csv: string, column: string): string[] {
  const parsed = parseCsv(csv);
  if (!parsed.ok) return [];
  const [header, ...body] = parsed.rows;
  const index = header?.indexOf(column) ?? -1;
  if (index < 0) return [];
  const codes = new Set<string>();
  for (const cells of body) {
    const cell = cells[index]?.trim();
    if (cell) codes.add(cell);
  }
  return [...codes];
}

function utcToday(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}
