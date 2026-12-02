import { prisma } from "../db";
import { lockTeacherForAssignment, teacherAssignmentConflict } from "./timetable";
import { canManageCourse, type Actor } from "../auth/permissions";

// A course offering is one subject taught to one learner group. Teachers are
// assigned here, with a start and an end, and more than one teacher may be
// open at the same time. Nothing in this module picks a primary teacher.
// Ending an assignment keeps the row. Retiring an offering keeps its meetings,
// marks, notes, and files.

type Db = typeof prisma;

export type OfferingTeacherView = {
  id: string;
  teacherId: string;
  teacherName: string;
  startsOn: string;
  endsOn: string | null;
  accessClosed: boolean;
  open: boolean;
};

export type OfferingListItem = {
  id: string;
  label: string;
  courseTitle: string;
  sectionName: string;
  centreName: string;
  active: boolean;
  teacherNames: string[];
};

export type OfferingDetail = {
  id: string;
  label: string;
  courseId: string;
  courseTitle: string;
  sectionId: string;
  sectionName: string;
  centerId: string;
  centreName: string;
  active: boolean;
  teachers: OfferingTeacherView[];
  centreTeachers: { id: string; displayName: string }[];
};

export type OfferingChoice = { id: string; label: string };

const NOT_FOUND = "That subject group was not found.";
const SAVED = "That change could not be saved. Check the details and try again.";
const RETIRED = "This subject is no longer active. New teaching work is closed.";

function dayText(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function parseDay(value: string): Date | null {
  const text = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const parsed = new Date(`${text}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function isOpen(endsOn: Date | null): boolean {
  return endsOn === null;
}

export async function listOfferings(
  actor: Actor,
  filter: { courseId?: string | null; sectionId?: string | null },
  db: Db = prisma,
): Promise<OfferingListItem[] | null> {
  if (actor.role !== "ADMIN" && actor.role !== "CENTER_DIRECTOR") return null;
  const courseId = filter.courseId?.trim() || undefined;
  const sectionId = filter.sectionId?.trim() || undefined;
  const rows = await db.courseOffering.findMany({
    where: {
      ...(actor.role === "ADMIN" ? {} : { section: { centerId: actor.centerId } }),
      ...(courseId ? { courseId } : {}),
      ...(sectionId ? { sectionId } : {}),
    },
    select: {
      id: true,
      active: true,
      course: { select: { title: true, centerId: true } },
      section: { select: { name: true, center: { select: { name: true } } } },
      teachers: {
        where: { endsOn: null },
        select: { teacher: { select: { displayName: true } }, accessClosed: true },
        orderBy: { teacher: { displayName: "asc" } },
      },
    },
    orderBy: [{ course: { title: "asc" } }, { section: { name: "asc" } }],
  });
  return rows
    .filter((row) => canManageCourse(actor, row.course.centerId))
    .map((row) => ({
      id: row.id,
      label: `${row.course.title} — ${row.section.name}`,
      courseTitle: row.course.title,
      sectionName: row.section.name,
      centreName: row.section.center.name,
      active: row.active,
      teacherNames: row.teachers.map((teacher) => {
        const name = teacher.teacher.displayName ?? "Teacher";
        return teacher.accessClosed ? `${name} (access closed)` : name;
      }),
    }));
}

async function loadManagedOffering(actor: Actor, offeringId: string, db: Db) {
  const offering = await db.courseOffering.findUnique({
    where: { id: offeringId },
    select: {
      id: true,
      active: true,
      courseId: true,
      sectionId: true,
      course: { select: { title: true, centerId: true } },
      section: { select: { name: true, centerId: true, center: { select: { name: true, timezone: true } } } },
    },
  });
  if (!offering) return null;
  if (offering.course.centerId !== offering.section.centerId) return null;
  if (!canManageCourse(actor, offering.section.centerId)) return null;
  return offering;
}

export async function readOffering(actor: Actor, offeringId: string, db: Db = prisma): Promise<OfferingDetail | null> {
  const offering = await loadManagedOffering(actor, offeringId, db);
  if (!offering) return null;
  const [teachers, centreTeachers] = await Promise.all([
    db.offeringTeacher.findMany({
      where: { offeringId: offering.id },
      select: {
        id: true,
        teacherId: true,
        startsOn: true,
        endsOn: true,
        accessClosed: true,
        teacher: { select: { displayName: true } },
      },
      orderBy: [{ startsOn: "desc" }],
    }),
    db.user.findMany({
      where: { centerId: offering.section.centerId, role: "TEACHER", active: true },
      select: { id: true, displayName: true },
      orderBy: { displayName: "asc" },
    }),
  ]);
  return {
    id: offering.id,
    label: `${offering.course.title} — ${offering.section.name}`,
    courseId: offering.courseId,
    courseTitle: offering.course.title,
    sectionId: offering.sectionId,
    sectionName: offering.section.name,
    centerId: offering.section.centerId,
    centreName: offering.section.center.name,
    active: offering.active,
    teachers: teachers.map((teacher) => ({
      id: teacher.id,
      teacherId: teacher.teacherId,
      teacherName: teacher.teacher.displayName ?? "Teacher",
      startsOn: dayText(teacher.startsOn),
      endsOn: teacher.endsOn ? dayText(teacher.endsOn) : null,
      accessClosed: teacher.accessClosed,
      open: isOpen(teacher.endsOn),
    })),
    centreTeachers: centreTeachers.flatMap((teacher) =>
      teacher.displayName ? [{ id: teacher.id, displayName: teacher.displayName }] : [],
    ),
  };
}

export async function createOffering(
  actor: Actor,
  input: { courseId: string; sectionId: string },
  db: Db = prisma,
): Promise<{ ok: true; offeringId: string } | { ok: false; message: string }> {
  if (actor.role === "TEACHER" || actor.role === "STUDENT") {
    return { ok: false, message: "You cannot create a subject group." };
  }
  const [course, section] = await Promise.all([
    db.course.findUnique({ where: { id: input.courseId }, select: { id: true, centerId: true } }),
    db.section.findUnique({ where: { id: input.sectionId }, select: { id: true, centerId: true } }),
  ]);
  if (!course || !section || !canManageCourse(actor, course.centerId) || !canManageCourse(actor, section.centerId)) {
    return { ok: false, message: "That course or group was not found." };
  }
  if (course.centerId !== section.centerId) {
    return { ok: false, message: "That course and that group are not in the same centre." };
  }

  const existing = await db.courseOffering.findUnique({
    where: { sectionId_courseId: { sectionId: section.id, courseId: course.id } },
    select: { id: true },
  });
  if (existing) return { ok: false, message: "This subject is already taught to that group." };

  try {
    const created = await db.courseOffering.create({
      data: { sectionId: section.id, courseId: course.id, active: true, legacySectionId: null },
      select: { id: true },
    });
    return { ok: true, offeringId: created.id };
  } catch {
    return { ok: false, message: "This subject is already taught to that group." };
  }
}

export async function setOfferingActive(
  actor: Actor,
  offeringId: string,
  active: boolean,
  db: Db = prisma,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const offering = await loadManagedOffering(actor, offeringId, db);
  if (!offering) return { ok: false, message: NOT_FOUND };
  if (offering.active === active) return { ok: true };
  try {
    await db.courseOffering.update({ where: { id: offering.id }, data: { active } });
    return { ok: true };
  } catch {
    return { ok: false, message: SAVED };
  }
}

export async function assignOfferingTeacher(
  actor: Actor,
  input: { offeringId: string; teacherId: string; startsOn: string },
  db: Db = prisma,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (actor.role === "TEACHER") return { ok: false, message: "You cannot assign teachers." };
  const offering = await loadManagedOffering(actor, input.offeringId, db);
  if (!offering) return { ok: false, message: NOT_FOUND };
  if (!offering.active) return { ok: false, message: RETIRED };

  const startsOn = parseDay(input.startsOn);
  if (!startsOn) return { ok: false, message: "Enter the date this teacher starts." };

  const teacher = await db.user.findUnique({
    where: { id: input.teacherId },
    select: { id: true, role: true, active: true, centerId: true },
  });
  if (!teacher || teacher.role !== "TEACHER" || !teacher.active || teacher.centerId !== offering.section.centerId) {
    return { ok: false, message: "That teacher is not at this centre." };
  }

  try {
    return await db.$transaction(async (tx) => {
      const conflict = await teacherAssignmentConflict(tx, {
        teacherId: teacher.id,
        offeringId: offering.id,
        sectionId: offering.sectionId,
        startsOn,
        timeZone: offering.section.center.timezone,
      });
      if (conflict) return { ok: false as const, message: conflict };
      const open = await tx.offeringTeacher.findFirst({
        where: { offeringId: offering.id, teacherId: teacher.id, endsOn: null },
        select: { id: true },
      });
      if (open) return { ok: false as const, message: "This teacher already has an open assignment for this subject." };
      await tx.offeringTeacher.create({
        data: {
          offeringId: offering.id,
          teacherId: teacher.id,
          startsOn,
          accessClosed: false,
        },
      });
      return { ok: true as const };
    });
  } catch {
    return { ok: false, message: "This teacher already has an open assignment for this subject." };
  }
}

export async function endOfferingTeacher(
  actor: Actor,
  input: { assignmentId: string; endsOn: string },
  db: Db = prisma,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (actor.role === "TEACHER") return { ok: false, message: "You cannot assign teachers." };
  const endsOn = parseDay(input.endsOn);
  if (!endsOn) return { ok: false, message: "Enter the last day this teacher is assigned." };

  const assignment = await db.offeringTeacher.findUnique({
    where: { id: input.assignmentId },
    select: {
      id: true,
      teacherId: true,
      startsOn: true,
      endsOn: true,
      offering: { select: { id: true, section: { select: { centerId: true } } } },
    },
  });
  if (!assignment || !canManageCourse(actor, assignment.offering.section.centerId)) {
    return { ok: false, message: "That assignment was not found." };
  }
  if (assignment.endsOn) return { ok: false, message: "This assignment has already ended." };
  if (endsOn.getTime() < assignment.startsOn.getTime()) {
    return { ok: false, message: "The end date cannot be before the start date." };
  }

  try {
    // The row stays. A later director can still see who taught this subject.
    // The teacher lock matches a class save, so an end and a new class cannot pass each other.
    await db.$transaction(async (tx) => {
      await lockTeacherForAssignment(tx, assignment.teacherId);
      await tx.offeringTeacher.update({ where: { id: assignment.id }, data: { endsOn } });
    });
    return { ok: true };
  } catch {
    return { ok: false, message: SAVED };
  }
}

export function offeringStatusLabel(active: boolean): string {
  return active ? "Active" : "Retired";
}

export function defaultStartDay(): string {
  return dayText(todayUtc());
}
