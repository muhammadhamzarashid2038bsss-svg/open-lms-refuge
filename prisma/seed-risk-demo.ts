// Adds attendance, assignments, and grades for the Check-in suggestions demo.
// Inserts a row only when its id is missing. Does not edit or remove anything.
// Safe to run again: a second run finds the same ids and leaves them in place.
//
// Only empty demo classes are used, so the new meetings are not mixed into a
// class that already has marks. Learners who already have attendance or grades
// are left alone. No notes and no private details are written.

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { Prisma } from "../generated/prisma/client";
import { prisma } from "../lib/db";
import {
  addCalendarDays,
  isValidTimeZone,
  localDateOfInstant,
  zonedDateTimeToUtc,
  type CivilDate,
} from "../lib/lms/timetable";
import {
  RISK_DEMO_CLASSES,
  TITLE_PREFIX,
  earliestDaysAgo,
  parseRiskConfig,
  previewLearner,
  recipesMatchBands,
  type ClassRecipe,
  type LearnerRecipe,
  type RiskConfig,
} from "./risk-demo-plan";

const MAX_POINTS = "100.00";

function riskDemoId(key: string): string {
  const hex = createHash("sha256").update(`open-lms-risk-demo:${key}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(12, 15)}-a${hex.slice(15, 18)}-${hex.slice(18, 30)}`;
}

function refuse(label: string): never {
  throw new Error(`Refusing to change existing ${label}. This script only inserts missing demo rows.`);
}

function civilNumber(date: CivilDate): number {
  return date.year * 10000 + date.month * 100 + date.day;
}

function instantOn(day: CivilDate, timeZone: string): Date {
  const instant = zonedDateTimeToUtc({ ...day, hour: 9, minute: 0 }, timeZone);
  if (!instant) throw new Error("The centre clock could not place a class time.");
  return instant;
}

type LearnerRow = {
  id: string;
  displayName: string;
  learnerCode: string;
  enrolledOn: Date;
  attendanceIds: string[];
  gradeIds: string[];
  submissionCount: number;
};

type ClassRow = {
  id: string;
  name: string;
  courseId: string | null;
  teacherId: string | null;
  offeringCount: number;
  sessionIds: string[];
  assignmentIds: string[];
  sessionTitles: string[];
  assignmentTitles: string[];
  enrollmentCount: number;
  learners: LearnerRow[];
};

async function loadClasses(centerId: string): Promise<ClassRow[]> {
  const sections = await prisma.section.findMany({
    where: { centerId },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      courseId: true,
      offerings: { select: { id: true } },
      sessions: { select: { id: true, title: true } },
      assignments: { select: { id: true, title: true } },
      teachers: {
        where: { endsOn: null, accessClosed: false },
        orderBy: { startsOn: "asc" },
        select: { teacherId: true, teacher: { select: { active: true, role: true } } },
      },
      enrollments: {
        select: {
          status: true,
          enrolledOn: true,
          withdrawnOn: true,
          learner: {
            select: {
              id: true,
              displayName: true,
              learnerCode: true,
              attendanceRecords: { select: { id: true, clientEventId: true } },
              gradeEntries: { select: { id: true } },
              submissions: { select: { id: true } },
            },
          },
        },
      },
    },
  });
  return sections.map((section) => {
    const teacher = section.teachers.find((row) => row.teacher.active && row.teacher.role === "TEACHER");
    return {
      id: section.id,
      name: section.name,
      courseId: section.courseId,
      teacherId: teacher?.teacherId ?? null,
      offeringCount: section.offerings.length,
      sessionIds: section.sessions.map((session) => session.id),
      assignmentIds: section.assignments.map((assignment) => assignment.id),
      sessionTitles: section.sessions.map((session) => session.title),
      assignmentTitles: section.assignments.map((assignment) => assignment.title),
      enrollmentCount: section.enrollments.length,
      learners: section.enrollments
        .filter((enrollment) => enrollment.status === "ACTIVE" && enrollment.withdrawnOn === null)
        .map((enrollment) => ({
          id: enrollment.learner.id,
          displayName: enrollment.learner.displayName,
          learnerCode: enrollment.learner.learnerCode,
          enrolledOn: enrollment.enrolledOn,
          attendanceIds: enrollment.learner.attendanceRecords.map((row) => row.clientEventId),
          gradeIds: enrollment.learner.gradeEntries.map((row) => row.id),
          submissionCount: enrollment.learner.submissions.length,
        }))
        .sort((a, b) => a.learnerCode.localeCompare(b.learnerCode)),
    };
  });
}

function plannedSessionIds(sectionId: string, recipe: ClassRecipe): string[] {
  return recipe.sessionDaysAgo.map((_, index) => riskDemoId(`session:${sectionId}:${recipe.key}:${index}`));
}

function plannedAssignmentIds(sectionId: string, recipe: ClassRecipe): string[] {
  return [
    ...recipe.paperDaysAgo.map((_, index) => riskDemoId(`paper:${sectionId}:${recipe.key}:${index}`)),
    ...recipe.digitalDaysAgo.map((_, index) => riskDemoId(`digital:${sectionId}:${recipe.key}:${index}`)),
  ];
}

function classIsEmpty(row: ClassRow): boolean {
  return (
    row.sessionIds.length === 0 &&
    row.assignmentIds.length === 0 &&
    row.learners.every(
      (learner) => learner.attendanceIds.length === 0 && learner.gradeIds.length === 0 && learner.submissionCount === 0,
    )
  );
}

function classIsOurs(row: ClassRow, recipe: ClassRecipe): boolean {
  const sessions = new Set(plannedSessionIds(row.id, recipe));
  const assignments = new Set(plannedAssignmentIds(row.id, recipe));
  if (row.sessionIds.length === 0 || row.sessionIds.some((id) => !sessions.has(id))) return false;
  if (row.assignmentIds.some((id) => !assignments.has(id))) return false;
  if (row.sessionTitles.some((title) => !title.startsWith(TITLE_PREFIX))) return false;
  if (row.assignmentTitles.some((title) => !title.startsWith(TITLE_PREFIX))) return false;
  const sessionIds = plannedSessionIds(row.id, recipe);
  const assignmentIds = plannedAssignmentIds(row.id, recipe);
  return row.learners.every((learner, learnerIndex) => {
    const learnerRecipe = recipe.learners[learnerIndex];
    if (!learnerRecipe) return false;
    const allowedAttendance = new Set(sessionIds.map((sessionId) => `risk-demo:${sessionId}:${learner.id}`));
    const allowedGrades = new Set(
      learnerRecipe.paperPoints.flatMap((points, index) => {
        if (points === null) return [];
        const assignmentId = assignmentIds[index];
        return assignmentId ? [riskDemoId(`grade:${assignmentId}:${learner.id}`)] : [];
      }),
    );
    return (
      learner.submissionCount === 0 &&
      learner.attendanceIds.every((id) => allowedAttendance.has(id)) &&
      learner.gradeIds.every((id) => allowedGrades.has(id))
    );
  });
}

function usableClass(row: ClassRow, today: CivilDate, timeZone: string): boolean {
  if (!row.courseId || !row.teacherId || row.offeringCount !== 1 || row.enrollmentCount !== 3 || row.learners.length !== 3) {
    return false;
  }
  const earliest = addCalendarDays(today, -earliestDaysAgo());
  return row.learners.every((learner) => {
    const enrolled = localDateOfInstant(learner.enrolledOn, timeZone);
    return enrolled !== null && civilNumber(enrolled) <= civilNumber(earliest);
  });
}

function chooseClasses(rows: ClassRow[], today: CivilDate, timeZone: string): { row: ClassRow; recipe: ClassRecipe }[] {
  const chosen: { row: ClassRow; recipe: ClassRecipe }[] = [];
  const used = new Set<string>();
  for (const recipe of RISK_DEMO_CLASSES) {
    const existing = rows.find(
      (row) => !used.has(row.id) && usableClass(row, today, timeZone) && classIsOurs(row, recipe),
    );
    if (existing) {
      chosen.push({ row: existing, recipe });
      used.add(existing.id);
    }
  }
  for (const recipe of RISK_DEMO_CLASSES) {
    if (chosen.some((item) => item.recipe.key === recipe.key)) continue;
    const empty = rows.find((row) => !used.has(row.id) && usableClass(row, today, timeZone) && classIsEmpty(row));
    if (!empty) return [];
    chosen.push({ row: empty, recipe });
    used.add(empty.id);
  }
  return chosen;
}

async function ensureSession(
  tx: Prisma.TransactionClient,
  sectionId: string,
  id: string,
  day: CivilDate,
  timeZone: string,
  title: string,
): Promise<"created" | "present"> {
  const startsAt = instantOn(day, timeZone);
  const endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000);
  const existing = await tx.classSession.findUnique({
    where: { id },
    select: { id: true, sectionId: true, startsAt: true, status: true },
  });
  if (existing) {
    if (existing.sectionId !== sectionId || existing.status !== "HELD" || existing.startsAt.getTime() !== startsAt.getTime()) {
      refuse(`class meeting ${title}`);
    }
    return "present";
  }
  await tx.classSession.create({
    data: {
      id,
      sectionId,
      title,
      startsAt,
      endsAt,
      deliveryMode: "IN_PERSON",
      meetingUrl: null,
      status: "HELD",
      linkedResourceId: null,
    },
  });
  return "created";
}

async function ensureAssignment(
  tx: Prisma.TransactionClient,
  sectionId: string,
  id: string,
  day: CivilDate,
  timeZone: string,
  title: string,
  kind: "PAPER" | "DIGITAL",
  teacherId: string,
): Promise<"created" | "present"> {
  const dueAt = instantOn(day, timeZone);
  const existing = await tx.assignment.findUnique({
    where: { id },
    select: { id: true, sectionId: true, kind: true, dueAt: true, maxPoints: true },
  });
  if (existing) {
    if (
      existing.sectionId !== sectionId ||
      existing.kind !== kind ||
      existing.dueAt?.getTime() !== dueAt.getTime() ||
      Number(existing.maxPoints) !== Number(MAX_POINTS)
    ) {
      refuse(`assignment ${title}`);
    }
    return "present";
  }
  await tx.assignment.create({
    data: {
      id,
      sectionId,
      title,
      kind,
      dueAt,
      maxPoints: MAX_POINTS,
      createdById: teacherId,
    },
  });
  return "created";
}

async function ensureAttendance(
  tx: Prisma.TransactionClient,
  input: {
    id: string;
    clientEventId: string;
    learnerId: string;
    sessionId: string;
    status: "PRESENT" | "ABSENT";
    deviceId: string;
    teacherId: string;
    recordedAt: Date;
  },
): Promise<"created" | "present"> {
  const existing = await tx.attendanceRecord.findUnique({
    where: { id: input.id },
    select: { id: true, learnerId: true, sessionId: true, status: true, reasonCode: true, clientEventId: true },
  });
  if (existing) {
    if (
      existing.learnerId !== input.learnerId ||
      existing.sessionId !== input.sessionId ||
      existing.status !== input.status ||
      existing.reasonCode !== null ||
      existing.clientEventId !== input.clientEventId
    ) {
      refuse(`attendance for ${input.learnerId}`);
    }
    return "present";
  }
  const byEvent = await tx.attendanceRecord.findUnique({
    where: { clientEventId: input.clientEventId },
    select: { id: true },
  });
  if (byEvent) refuse(`attendance event ${input.clientEventId}`);
  await tx.attendanceRecord.create({
    data: {
      id: input.id,
      clientEventId: input.clientEventId,
      learnerId: input.learnerId,
      sessionId: input.sessionId,
      status: input.status,
      reasonCode: null,
      deviceId: input.deviceId,
      recordedById: input.teacherId,
      recordedAt: input.recordedAt,
      syncedAt: input.recordedAt,
      createdOffline: false,
    },
  });
  return "created";
}

async function ensureGrade(
  tx: Prisma.TransactionClient,
  input: {
    id: string;
    versionId: string;
    assignmentId: string;
    learnerId: string;
    points: string;
    deviceId: string;
    teacherId: string;
    recordedAt: Date;
  },
): Promise<"created" | "present"> {
  const existing = await tx.gradeEntry.findUnique({
    where: { id: input.id },
    select: { id: true, assignmentId: true, learnerId: true, points: true, academicNote: true },
  });
  if (existing) {
    if (
      existing.assignmentId !== input.assignmentId ||
      existing.learnerId !== input.learnerId ||
      existing.academicNote !== null ||
      Number(existing.points).toFixed(2) !== input.points
    ) {
      refuse(`grade ${input.id}`);
    }
  } else {
    const occupied = await tx.gradeEntry.findFirst({
      where: { assignmentId: input.assignmentId, learnerId: input.learnerId },
      select: { id: true },
    });
    if (occupied) refuse(`grade for ${input.learnerId}`);
    await tx.gradeEntry.create({
      data: {
        id: input.id,
        assignmentId: input.assignmentId,
        learnerId: input.learnerId,
        points: input.points,
        academicNote: null,
        recordedById: input.teacherId,
        deviceId: input.deviceId,
        versionVector: { [input.deviceId]: 1 },
        deviceRecordedAt: input.recordedAt,
        syncedAt: input.recordedAt,
        createdOffline: false,
      },
    });
  }
  const version = await tx.gradeEntryVersion.findUnique({
    where: { id: input.versionId },
    select: { id: true, gradeEntryId: true, academicNote: true },
  });
  if (version) {
    if (version.gradeEntryId !== input.id || version.academicNote !== null) refuse(`grade history ${input.id}`);
    return existing ? "present" : "created";
  }
  await tx.gradeEntryVersion.create({
    data: {
      id: input.versionId,
      gradeEntryId: input.id,
      points: input.points,
      academicNote: null,
      recordedById: input.teacherId,
      deviceId: input.deviceId,
      versionVector: { [input.deviceId]: 1 },
      deviceRecordedAt: input.recordedAt,
      syncedAt: input.recordedAt,
      createdOffline: false,
      preservedFromConflict: false,
    },
  });
  return "created";
}

async function seedClass(
  row: ClassRow,
  recipe: ClassRecipe,
  today: CivilDate,
  timeZone: string,
  deviceId: string,
  config: RiskConfig,
): Promise<{ learner: LearnerRow; recipe: LearnerRecipe; attendance: number; grades: number; score: number }[]> {
  if (!row.teacherId) throw new Error(`Class ${row.name} has no teacher.`);
  const teacherId = row.teacherId;
  const sessionIds = plannedSessionIds(row.id, recipe);
  const assignmentIds = plannedAssignmentIds(row.id, recipe);
  return prisma.$transaction(async (tx) => {
    for (let index = 0; index < recipe.sessionDaysAgo.length; index += 1) {
      const daysAgo = recipe.sessionDaysAgo[index];
      const id = sessionIds[index];
      if (daysAgo === undefined || !id) throw new Error("Missing class meeting.");
      await ensureSession(
        tx,
        row.id,
        id,
        addCalendarDays(today, -daysAgo),
        timeZone,
        `${TITLE_PREFIX}${recipe.key} meeting ${index + 1}`,
      );
    }
    for (let index = 0; index < recipe.paperDaysAgo.length; index += 1) {
      const daysAgo = recipe.paperDaysAgo[index];
      const id = assignmentIds[index];
      if (daysAgo === undefined || !id) throw new Error("Missing paper assignment.");
      await ensureAssignment(
        tx,
        row.id,
        id,
        addCalendarDays(today, -daysAgo),
        timeZone,
        `${TITLE_PREFIX}${recipe.key} paper ${index + 1}`,
        "PAPER",
        teacherId,
      );
    }
    for (let index = 0; index < recipe.digitalDaysAgo.length; index += 1) {
      const daysAgo = recipe.digitalDaysAgo[index];
      const id = assignmentIds[recipe.paperDaysAgo.length + index];
      if (daysAgo === undefined || !id) throw new Error("Missing file assignment.");
      await ensureAssignment(
        tx,
        row.id,
        id,
        addCalendarDays(today, -daysAgo),
        timeZone,
        `${TITLE_PREFIX}${recipe.key} file ${index + 1}`,
        "DIGITAL",
        teacherId,
      );
    }
    const results: { learner: LearnerRow; recipe: LearnerRecipe; attendance: number; grades: number; score: number }[] = [];
    for (let learnerIndex = 0; learnerIndex < recipe.learners.length; learnerIndex += 1) {
      const learnerRecipe = recipe.learners[learnerIndex];
      const learner = row.learners[learnerIndex];
      if (!learnerRecipe || !learner) throw new Error(`Class ${row.name} is missing a learner.`);
      let attendance = 0;
      let grades = 0;
      for (let index = 0; index < learnerRecipe.attendance.length; index += 1) {
        const status = learnerRecipe.attendance[index];
        const sessionId = sessionIds[index];
        const daysAgo = recipe.sessionDaysAgo[index];
        if (!status || !sessionId || daysAgo === undefined) throw new Error("Missing attendance plan.");
        const recordedAt = instantOn(addCalendarDays(today, -daysAgo), timeZone);
        const state = await ensureAttendance(tx, {
          id: riskDemoId(`attendance:${sessionId}:${learner.id}`),
          clientEventId: `risk-demo:${sessionId}:${learner.id}`,
          learnerId: learner.id,
          sessionId,
          status,
          deviceId,
          teacherId,
          recordedAt,
        });
        if (state === "created") attendance += 1;
      }
      for (let index = 0; index < learnerRecipe.paperPoints.length; index += 1) {
        const points = learnerRecipe.paperPoints[index];
        const assignmentId = assignmentIds[index];
        const daysAgo = recipe.paperDaysAgo[index];
        if (points === null || points === undefined || !assignmentId || daysAgo === undefined) continue;
        const state = await ensureGrade(tx, {
          id: riskDemoId(`grade:${assignmentId}:${learner.id}`),
          versionId: riskDemoId(`grade-version:${assignmentId}:${learner.id}`),
          assignmentId,
          learnerId: learner.id,
          points: points.toFixed(2),
          deviceId,
          teacherId,
          recordedAt: instantOn(addCalendarDays(today, -daysAgo), timeZone),
        });
        if (state === "created") grades += 1;
      }
      results.push({
        learner,
        recipe: learnerRecipe,
        attendance,
        grades,
        score: previewLearner(recipe, learnerRecipe, config).score,
      });
    }
    return results;
  });
}

function recordsAdded(recipe: ClassRecipe, attendance: number, grades: number, className: string): string {
  const shared = `${className}: ${recipe.sessionDaysAgo.length} meetings, ${recipe.paperDaysAgo.length} paper tasks, ${recipe.digitalDaysAgo.length} file tasks with no upload`;
  if (attendance === 0 && grades === 0) return `already present (${shared})`;
  return `${attendance} new attendance marks, ${grades} new grades (${shared})`;
}

async function main(): Promise<void> {
  const config = parseRiskConfig(readFileSync(join(process.cwd(), "services/risk_engine/config.toml"), "utf8"));
  const bandError = recipesMatchBands(config);
  if (bandError) {
    console.error(`${bandError} No rows were written.`);
    process.exitCode = 1;
    return;
  }

  const center = await prisma.center.findUnique({
    where: { code: "DEMO" },
    select: { id: true, timezone: true, watchRiskThreshold: true, highRiskThreshold: true },
  });
  if (!center) {
    console.error("No centre with code DEMO. No rows were written.");
    process.exitCode = 1;
    return;
  }
  if (!isValidTimeZone(center.timezone)) {
    console.error("The DEMO centre clock could not be read. No rows were written.");
    process.exitCode = 1;
    return;
  }
  const centerConfig: RiskConfig = {
    ...config,
    watch: center.watchRiskThreshold,
    high: center.highRiskThreshold,
  };
  const centerBandError = recipesMatchBands(centerConfig);
  if (centerBandError) {
    console.error(
      `${centerBandError} The DEMO centre Watch/High levels are ${center.watchRiskThreshold} and ${center.highRiskThreshold}. No rows were written.`,
    );
    process.exitCode = 1;
    return;
  }

  const today = localDateOfInstant(new Date(), center.timezone);
  if (!today) {
    console.error("The DEMO centre clock could not be read. No rows were written.");
    process.exitCode = 1;
    return;
  }
  const device = await prisma.device.findFirst({
    where: { centerId: center.id },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!device) {
    console.error("The DEMO centre has no recorded phone or laptop, so attendance cannot be stored. No rows were written.");
    process.exitCode = 1;
    return;
  }

  const chosen = chooseClasses(await loadClasses(center.id), today, center.timezone);
  if (chosen.length !== RISK_DEMO_CLASSES.length) {
    console.error(
      "Could not find two demo classes that still have insufficient data: each needs exactly three enrolled learners, a teacher, and no attendance, grades, or assignments yet. Run npm run db:seed:teachers first if those extra classes are not loaded. No rows were written.",
    );
    process.exitCode = 1;
    return;
  }

  const table: string[][] = [["Learner", "Intended level", "Records added"]];
  for (const item of chosen) {
    const seeded = await seedClass(item.row, item.recipe, today, center.timezone, device.id, centerConfig);
    for (const result of seeded) {
      const added = recordsAdded(item.recipe, result.attendance, result.grades, item.row.name);
      table.push([
        `${result.learner.displayName} (${result.learner.learnerCode})`,
        `${result.recipe.intendedLevel} (${result.score})`,
        added,
      ]);
    }
  }

  const widths = table[0]?.map((_, column) => Math.max(...table.map((row) => (row[column] ?? "").length))) ?? [];
  for (const row of table) {
    console.log(row.map((cell, index) => cell.padEnd(widths[index] ?? cell.length)).join("  "));
  }
  console.log("");
  console.log('Click "Run risk assessment" again on the Check-in suggestions page. Saved suggestions stay as they are until you do.');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
