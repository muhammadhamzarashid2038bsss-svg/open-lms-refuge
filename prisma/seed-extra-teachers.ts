// Adds six synthetic teachers to the existing DEMO centre.
// Inserts a row only when its id is missing. Does not edit or remove users,
// classes, learners, or any other existing row. Safe to run again.
//
// Do not use prisma/seed.ts for this. That file deletes the DEMO centre and
// rebuilds the original three teachers. Running it later removes these six.

import { hashSecret } from "../lib/auth/password";
import { prisma } from "../lib/db";
import { Prisma } from "../generated/prisma/client";
import {
  EXTRA_CENTER_CODE,
  EXTRA_ENROLLED_ON,
  EXTRA_LEARNER_PIN,
  EXTRA_TEACHER_PASSWORD,
  EXTRA_TEACHERS,
  type ExtraLearnerPlan,
  type ExtraTeacherPlan,
} from "./extra-teachers";

type RowState = "created" | "present";

function refuse(label: string): never {
  throw new Error(`Refusing to change existing ${label}. This script only inserts missing demo rows.`);
}

async function ensureTeacher(
  tx: Prisma.TransactionClient,
  centerId: string,
  plan: ExtraTeacherPlan,
  passwordHash: string,
): Promise<RowState> {
  const byId = await tx.user.findUnique({
    where: { id: plan.userId },
    select: { id: true, email: true, centerId: true, role: true },
  });
  if (byId) {
    if (byId.email !== plan.email || byId.centerId !== centerId || byId.role !== "TEACHER") refuse(plan.email);
    return "present";
  }
  const byEmail = await tx.user.findUnique({ where: { email: plan.email }, select: { id: true } });
  if (byEmail) refuse(plan.email);
  await tx.user.create({
    data: {
      id: plan.userId,
      centerId,
      role: "TEACHER",
      email: plan.email,
      passwordHash,
      displayName: plan.displayName,
      active: true,
    },
  });
  return "created";
}

async function ensureCourse(
  tx: Prisma.TransactionClient,
  centerId: string,
  plan: ExtraTeacherPlan,
): Promise<RowState> {
  const byId = await tx.course.findUnique({
    where: { id: plan.courseId },
    select: { id: true, centerId: true, code: true, title: true, academicYear: true, semester: true },
  });
  if (byId) {
    if (
      byId.centerId !== centerId ||
      byId.code !== plan.courseCode ||
      byId.title !== plan.courseTitle ||
      byId.academicYear !== 2026 ||
      byId.semester !== "SEMESTER_1"
    ) {
      refuse(`course ${plan.courseCode}`);
    }
    return "present";
  }
  const byCode = await tx.course.findFirst({
    where: { centerId, code: plan.courseCode, academicYear: 2026, semester: "SEMESTER_1" },
    select: { id: true },
  });
  if (byCode) refuse(`course ${plan.courseCode}`);
  await tx.course.create({
    data: {
      id: plan.courseId,
      centerId,
      title: plan.courseTitle,
      code: plan.courseCode,
      academicYear: 2026,
      semester: "SEMESTER_1",
      summary: "Synthetic class for one extra demo teacher. No real learners.",
    },
  });
  return "created";
}

async function ensureSection(
  tx: Prisma.TransactionClient,
  centerId: string,
  plan: ExtraTeacherPlan,
): Promise<RowState> {
  const byId = await tx.section.findUnique({
    where: { id: plan.sectionId },
    select: { id: true, centerId: true, courseId: true, name: true },
  });
  if (byId) {
    if (byId.centerId !== centerId || byId.courseId !== plan.courseId || byId.name !== plan.sectionName) {
      refuse(`class ${plan.sectionName}`);
    }
    return "present";
  }
  const byName = await tx.section.findFirst({
    where: { courseId: plan.courseId, name: plan.sectionName },
    select: { id: true },
  });
  if (byName) refuse(`class ${plan.sectionName}`);
  // The database copies centerId from the course and creates the one subject
  // (offering) this class teaches. Passing centerId as well keeps the row on
  // the DEMO centre if that copy ever disagrees.
  await tx.section.create({
    data: {
      id: plan.sectionId,
      courseId: plan.courseId,
      centerId,
      name: plan.sectionName,
    },
  });
  return "created";
}

async function ensureAssignment(
  tx: Prisma.TransactionClient,
  plan: ExtraTeacherPlan,
): Promise<RowState> {
  const byId = await tx.sectionTeacher.findUnique({
    where: { id: plan.sectionTeacherId },
    select: { id: true, sectionId: true, teacherId: true, endsOn: true },
  });
  let state: RowState = "present";
  if (byId) {
    if (byId.sectionId !== plan.sectionId || byId.teacherId !== plan.userId || byId.endsOn !== null) {
      refuse(`assignment for ${plan.email}`);
    }
  } else {
    const open = await tx.sectionTeacher.findFirst({
      where: { sectionId: plan.sectionId, teacherId: plan.userId, endsOn: null },
      select: { id: true },
    });
    if (open) refuse(`assignment for ${plan.email}`);
    await tx.sectionTeacher.create({
      data: {
        id: plan.sectionTeacherId,
        sectionId: plan.sectionId,
        teacherId: plan.userId,
        startsOn: EXTRA_ENROLLED_ON,
        endsOn: null,
      },
    });
    state = "created";
  }
  // Teaching permission is the subject assignment, not the class row. Creating
  // the class inserts the subject through a database trigger and copies this
  // assignment onto it. If either copy is missing, add it. Do not edit a copy
  // that is already there.
  await ensureOfferingLink(tx, plan);
  return state;
}

async function ensureOfferingLink(tx: Prisma.TransactionClient, plan: ExtraTeacherPlan): Promise<void> {
  let offering = await tx.courseOffering.findFirst({
    where: { sectionId: plan.sectionId, courseId: plan.courseId, active: true },
    select: { id: true },
  });
  if (!offering) {
    const byId = await tx.courseOffering.findUnique({
      where: { id: plan.offeringId },
      select: { id: true, sectionId: true, courseId: true },
    });
    if (byId && (byId.sectionId !== plan.sectionId || byId.courseId !== plan.courseId)) {
      refuse(`subject for ${plan.email}`);
    }
    if (!byId) {
      await tx.courseOffering.create({
        data: {
          id: plan.offeringId,
          sectionId: plan.sectionId,
          courseId: plan.courseId,
          active: true,
          legacySectionId: plan.sectionId,
        },
      });
    }
    offering = { id: byId?.id ?? plan.offeringId };
  }
  const link = await tx.offeringTeacher.findFirst({
    where: { offeringId: offering.id, teacherId: plan.userId, endsOn: null, accessClosed: false },
    select: { id: true },
  });
  if (link) return;
  const sameId = await tx.offeringTeacher.findUnique({
    where: { id: plan.sectionTeacherId },
    select: { id: true, offeringId: true, teacherId: true },
  });
  if (sameId) {
    if (sameId.offeringId !== offering.id || sameId.teacherId !== plan.userId) {
      refuse(`subject assignment for ${plan.email}`);
    }
    return;
  }
  await tx.offeringTeacher.create({
    data: {
      id: plan.sectionTeacherId,
      offeringId: offering.id,
      teacherId: plan.userId,
      startsOn: EXTRA_ENROLLED_ON,
      endsOn: null,
      accessClosed: false,
    },
  });
}

async function ensureLearner(
  tx: Prisma.TransactionClient,
  centerId: string,
  plan: ExtraTeacherPlan,
  learner: ExtraLearnerPlan,
  pinHash: string,
): Promise<RowState> {
  const user = await tx.user.findUnique({
    where: { id: learner.userId },
    select: { id: true, centerId: true, role: true, email: true },
  });
  if (user) {
    if (user.centerId !== centerId || user.role !== "STUDENT" || user.email !== null) {
      refuse(`learner ${learner.learnerCode}`);
    }
  } else {
    await tx.user.create({
      data: {
        id: learner.userId,
        centerId,
        role: "STUDENT",
        email: null,
        passwordHash: null,
        displayName: null,
        active: true,
      },
    });
  }

  const profile = await tx.learnerProfile.findUnique({
    where: { id: learner.profileId },
    select: { id: true, userId: true, centerId: true, learnerCode: true },
  });
  if (profile) {
    if (profile.userId !== learner.userId || profile.centerId !== centerId || profile.learnerCode !== learner.learnerCode) {
      refuse(`learner ${learner.learnerCode}`);
    }
  } else {
    const byCode = await tx.learnerProfile.findFirst({
      where: { centerId, learnerCode: learner.learnerCode },
      select: { id: true },
    });
    if (byCode) refuse(`learner ${learner.learnerCode}`);
    await tx.learnerProfile.create({
      data: {
        id: learner.profileId,
        userId: learner.userId,
        centerId,
        learnerCode: learner.learnerCode,
        displayName: learner.displayName,
        ageBand: learner.ageBand,
        pinHash,
      },
    });
  }

  const enrollment = await tx.enrollment.findUnique({
    where: { id: learner.enrollmentId },
    select: { id: true, sectionId: true, learnerId: true, status: true },
  });
  if (enrollment) {
    if (enrollment.sectionId !== plan.sectionId || enrollment.learnerId !== learner.profileId || enrollment.status !== "ACTIVE") {
      refuse(`enrollment ${learner.learnerCode}`);
    }
    return user && profile ? "present" : "created";
  }
  const existingSeat = await tx.enrollment.findFirst({
    where: { sectionId: plan.sectionId, learnerId: learner.profileId },
    select: { id: true },
  });
  if (existingSeat) refuse(`enrollment ${learner.learnerCode}`);
  await tx.enrollment.create({
    data: {
      id: learner.enrollmentId,
      sectionId: plan.sectionId,
      learnerId: learner.profileId,
      status: "ACTIVE",
      enrolledOn: EXTRA_ENROLLED_ON,
      withdrawnOn: null,
    },
  });
  return "created";
}

async function ensureAudit(
  tx: Prisma.TransactionClient,
  centerId: string,
  plan: ExtraTeacherPlan,
  teacherState: RowState,
): Promise<void> {
  if (teacherState !== "created") return;
  const existing = await tx.auditLog.findUnique({ where: { id: plan.auditId }, select: { id: true } });
  if (existing) return;
  await tx.auditLog.create({
    data: {
      id: plan.auditId,
      centerId,
      actorId: null,
      action: "CREATE",
      entityType: "USER",
      entityId: plan.userId,
      deviceId: null,
      metadata: { source: "synthetic-extra-teachers" },
    },
  });
}

async function addTeacher(
  centerId: string,
  plan: ExtraTeacherPlan,
  passwordHash: string,
  pinHashes: string[],
): Promise<{ teacher: RowState; learnersCreated: number }> {
  return prisma.$transaction(async (tx) => {
    const teacher = await ensureTeacher(tx, centerId, plan, passwordHash);
    await ensureCourse(tx, centerId, plan);
    await ensureSection(tx, centerId, plan);
    await ensureAssignment(tx, plan);
    let learnersCreated = 0;
    for (let index = 0; index < plan.learners.length; index += 1) {
      const learner = plan.learners[index];
      const pinHash = pinHashes[index];
      if (!learner || !pinHash) throw new Error(`Missing learner plan for ${plan.email}.`);
      const state = await ensureLearner(tx, centerId, plan, learner, pinHash);
      if (state === "created") learnersCreated += 1;
    }
    await ensureAudit(tx, centerId, plan, teacher);
    return { teacher, learnersCreated };
  });
}

async function main(): Promise<void> {
  const center = await prisma.center.findUnique({
    where: { code: EXTRA_CENTER_CODE },
    select: { id: true, code: true },
  });
  if (!center) {
    console.error(
      `No centre with code ${EXTRA_CENTER_CODE}. This script did not create a centre and did not change any rows.`,
    );
    process.exitCode = 1;
    return;
  }

  // Hash before the database transaction. scrypt is slow on purpose, and the
  // hash is written only when the row is missing. An existing password is left
  // as it is, so a second run does not replace it.
  const passwordHashes = EXTRA_TEACHERS.map(() => hashSecret(EXTRA_TEACHER_PASSWORD));
  const pinHashes = EXTRA_TEACHERS.map((plan) => plan.learners.map(() => hashSecret(EXTRA_LEARNER_PIN)));

  let createdTeachers = 0;
  let presentTeachers = 0;
  let createdLearners = 0;
  const failures: string[] = [];

  for (let index = 0; index < EXTRA_TEACHERS.length; index += 1) {
    const plan = EXTRA_TEACHERS[index];
    const passwordHash = passwordHashes[index];
    const pins = pinHashes[index];
    if (!plan || !passwordHash || !pins) continue;
    try {
      const result = await addTeacher(center.id, plan, passwordHash, pins);
      if (result.teacher === "created") createdTeachers += 1;
      else presentTeachers += 1;
      createdLearners += result.learnersCreated;
      const verb = result.teacher === "created" ? "added" : "already present";
      console.log(
        `${plan.email} ${verb}. Class ${plan.sectionName} (${plan.courseCode}). Learners ${plan.learners
          .map((learner) => learner.learnerCode)
          .join(", ")}.`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      failures.push(`${plan.email}: ${message}`);
      console.error(`${plan.email} was not changed. ${message}`);
    }
  }

  console.log(
    `Finished. Added ${createdTeachers} teachers and ${createdLearners} learners. Left ${presentTeachers} existing teachers unchanged.`,
  );
  console.log(`Staff password for these accounts: ${EXTRA_TEACHER_PASSWORD}`);
  console.log(`Learner PIN: ${EXTRA_LEARNER_PIN}. Centre code: ${EXTRA_CENTER_CODE}.`);
  if (failures.length > 0) {
    console.error(`${failures.length} teacher(s) were skipped because an existing row disagreed.`);
    process.exitCode = 1;
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
