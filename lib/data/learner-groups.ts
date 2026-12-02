import { prisma } from "../db";
import { canManageCourse, type Actor } from "../auth/permissions";

// A section is a learner group. It is not a subject. Creating one does not
// create a course and does not create an offering. The subject link is a
// course offering, made afterwards from a course that already exists.

type Db = typeof prisma;

export type ManagedCentre = { id: string; name: string; code: string };

export type GroupOffering = {
  id: string;
  active: boolean;
  courseTitle: string;
  label: string;
};

export type GroupListItem = {
  id: string;
  name: string;
  centreName: string;
  learnerCount: number;
  offerings: GroupOffering[];
};

export type GroupLearner = {
  enrollmentId: string;
  learnerId: string;
  learnerCode: string;
  displayName: string;
  status: string;
};

export type GroupDetail = {
  id: string;
  name: string;
  centerId: string;
  centreName: string;
  offerings: GroupOffering[];
  learners: GroupLearner[];
  centreLearners: { id: string; learnerCode: string; displayName: string }[];
};

const NOT_FOUND = "That group was not found.";
const SAVED = "That change could not be saved. Check the details and try again.";

function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export async function listManagedCentres(actor: Actor, db: Db = prisma): Promise<ManagedCentre[]> {
  if (actor.role === "ADMIN") {
    return db.center.findMany({
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
    });
  }
  if (actor.role !== "CENTER_DIRECTOR") return [];
  return db.center.findMany({
    where: { id: actor.centerId },
    select: { id: true, name: true, code: true },
  });
}

function offeringView(courseTitle: string, sectionName: string, id: string, active: boolean): GroupOffering {
  return { id, active, courseTitle, label: `${courseTitle} — ${sectionName}` };
}

export async function listLearnerGroups(actor: Actor, db: Db = prisma): Promise<GroupListItem[] | null> {
  if (actor.role !== "ADMIN" && actor.role !== "CENTER_DIRECTOR") return null;
  const rows = await db.section.findMany({
    where: actor.role === "ADMIN" ? {} : { centerId: actor.centerId },
    select: {
      id: true,
      name: true,
      center: { select: { name: true } },
      enrollments: { where: { status: "ACTIVE" }, select: { id: true } },
      offerings: {
        select: { id: true, active: true, course: { select: { title: true } } },
        orderBy: { course: { title: "asc" } },
      },
    },
    orderBy: [{ center: { name: "asc" } }, { name: "asc" }],
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    centreName: row.center.name,
    learnerCount: row.enrollments.length,
    offerings: row.offerings.map((offering) => offeringView(offering.course.title, row.name, offering.id, offering.active)),
  }));
}

async function managedSection(actor: Actor, sectionId: string, db: Db) {
  const section = await db.section.findUnique({
    where: { id: sectionId },
    select: { id: true, name: true, centerId: true },
  });
  if (!section || !canManageCourse(actor, section.centerId)) return null;
  return section;
}

export async function createLearnerGroup(
  actor: Actor,
  input: { name: string; centerId?: string | null },
  db: Db = prisma,
): Promise<{ ok: true; sectionId: string } | { ok: false; message: string }> {
  const centerId = (input.centerId ?? "").trim() || actor.centerId;
  if (!canManageCourse(actor, centerId)) return { ok: false, message: "You cannot create a group here." };
  const name = input.name.trim();
  if (name.length < 2) return { ok: false, message: "Group name needs at least 2 characters." };

  const centre = await db.center.findUnique({ where: { id: centerId }, select: { id: true } });
  if (!centre) return { ok: false, message: "You cannot create a group here." };

  try {
    // courseId stays empty on purpose. The database trigger then does not
    // invent a subject or an offering for this group.
    const section = await db.section.create({
      data: { name, centerId, courseId: null },
      select: { id: true },
    });
    return { ok: true, sectionId: section.id };
  } catch {
    return { ok: false, message: "A group with that name already exists at this centre." };
  }
}

export async function updateLearnerGroup(
  actor: Actor,
  sectionId: string,
  name: string,
  db: Db = prisma,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const section = await managedSection(actor, sectionId, db);
  if (!section) return { ok: false, message: NOT_FOUND };
  const trimmed = name.trim();
  if (trimmed.length < 2) return { ok: false, message: "Group name needs at least 2 characters." };
  try {
    await db.section.update({ where: { id: section.id }, data: { name: trimmed } });
    return { ok: true };
  } catch {
    return { ok: false, message: "A group with that name already exists at this centre." };
  }
}

export async function readLearnerGroup(actor: Actor, sectionId: string, db: Db = prisma): Promise<GroupDetail | null> {
  if (actor.role !== "ADMIN" && actor.role !== "CENTER_DIRECTOR") return null;
  const row = await db.section.findUnique({
    where: { id: sectionId },
    select: {
      id: true,
      name: true,
      centerId: true,
      center: { select: { name: true } },
      offerings: {
        select: { id: true, active: true, course: { select: { title: true } } },
        orderBy: { course: { title: "asc" } },
      },
      enrollments: {
        select: {
          id: true,
          status: true,
          learner: { select: { id: true, learnerCode: true, displayName: true } },
        },
        orderBy: { learner: { displayName: "asc" } },
      },
    },
  });
  if (!row || !canManageCourse(actor, row.centerId)) return null;

  const learners = await db.learnerProfile.findMany({
    where: { centerId: row.centerId },
    select: { id: true, learnerCode: true, displayName: true },
    orderBy: { displayName: "asc" },
  });

  return {
    id: row.id,
    name: row.name,
    centerId: row.centerId,
    centreName: row.center.name,
    offerings: row.offerings.map((offering) => offeringView(offering.course.title, row.name, offering.id, offering.active)),
    learners: row.enrollments.map((enrollment) => ({
      enrollmentId: enrollment.id,
      learnerId: enrollment.learner.id,
      learnerCode: enrollment.learner.learnerCode,
      displayName: enrollment.learner.displayName,
      status: enrollment.status,
    })),
    centreLearners: learners,
  };
}

export async function enrolLearner(
  actor: Actor,
  sectionId: string,
  learnerId: string,
  db: Db = prisma,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const section = await managedSection(actor, sectionId, db);
  if (!section) return { ok: false, message: NOT_FOUND };
  const learner = await db.learnerProfile.findUnique({
    where: { id: learnerId },
    select: { id: true, centerId: true },
  });
  if (!learner || learner.centerId !== section.centerId) {
    return { ok: false, message: "That learner is not at this centre." };
  }

  const existing = await db.enrollment.findUnique({
    where: { sectionId_learnerId: { sectionId: section.id, learnerId: learner.id } },
    select: { id: true, status: true },
  });
  if (existing?.status === "ACTIVE") return { ok: false, message: "This learner is already in the group." };

  const enrolledOn = todayUtc();
  try {
    if (existing) {
      await db.enrollment.update({
        where: { id: existing.id },
        data: { status: "ACTIVE", enrolledOn, withdrawnOn: null, completedOn: null },
      });
    } else {
      await db.enrollment.create({
        data: { sectionId: section.id, learnerId: learner.id, status: "ACTIVE", enrolledOn },
      });
    }
    return { ok: true };
  } catch {
    return { ok: false, message: SAVED };
  }
}

export async function withdrawLearner(
  actor: Actor,
  sectionId: string,
  learnerId: string,
  db: Db = prisma,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const section = await managedSection(actor, sectionId, db);
  if (!section) return { ok: false, message: NOT_FOUND };
  const existing = await db.enrollment.findUnique({
    where: { sectionId_learnerId: { sectionId: section.id, learnerId } },
    select: { id: true, status: true },
  });
  if (!existing || existing.status !== "ACTIVE") {
    return { ok: false, message: "This learner is not currently in the group." };
  }
  try {
    await db.enrollment.update({
      where: { id: existing.id },
      data: { status: "WITHDRAWN", withdrawnOn: todayUtc(), completedOn: null },
    });
    return { ok: true };
  } catch {
    return { ok: false, message: SAVED };
  }
}
