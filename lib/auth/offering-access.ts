// Teaching access follows the course offering, not the whole learner group.
// A group can study more than one subject. Two teachers in the same group must
// not see each other's attendance, marks, notes, or restricted materials.
// A section-only save still works when the group has exactly one offering,
// which is how the current screens and the demo data are shaped. More than one
// offering is refused instead of guessing.

import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import type { Actor } from "./permissions";
import { prisma } from "../db";

export const AMBIGUOUS_OFFERING = "This group has more than one subject. Open the subject you mean.";
export const MISSING_OFFERING = "This group does not have a subject yet.";
export const OFFERING_NOT_FOUND = "That subject was not found.";
export const OFFERING_MISMATCH = "That subject does not belong to this group or course.";
export const NOT_ASSIGNED = "You are not assigned to this subject.";
export const OTHER_CENTRE = "That subject is in another centre.";
export const OFFERING_INACTIVE = "This subject is no longer active.";

export type ResolvedOffering = {
  id: string;
  sectionId: string;
  courseId: string;
  centerId: string;
  active: boolean;
};

type OfferingDb = Pick<PrismaClient, "courseOffering" | "section">;

const offeringSelect = {
  id: true,
  sectionId: true,
  courseId: true,
  active: true,
  section: { select: { centerId: true } },
} as const;

type OfferingRow = Prisma.CourseOfferingGetPayload<{ select: typeof offeringSelect }>;

function toResolved(row: OfferingRow): ResolvedOffering {
  return {
    id: row.id,
    sectionId: row.sectionId,
    courseId: row.courseId,
    centerId: row.section.centerId,
    active: row.active,
  };
}

export async function resolveSectionOffering(
  sectionId: string,
  db: OfferingDb = prisma,
): Promise<{ ok: true; offering: ResolvedOffering } | { ok: false; code: "none" | "ambiguous"; message: string }> {
  const rows = await db.courseOffering.findMany({
    where: { sectionId },
    select: offeringSelect,
    orderBy: { id: "asc" },
  });
  if (rows.length === 0) return { ok: false, code: "none", message: MISSING_OFFERING };
  if (rows.length > 1) return { ok: false, code: "ambiguous", message: AMBIGUOUS_OFFERING };
  const only = rows[0];
  if (!only) return { ok: false, code: "none", message: MISSING_OFFERING };
  return { ok: true, offering: toResolved(only) };
}

export function teacherHasOffering(actor: Actor, offeringId: string): boolean {
  return actor.active && actor.role === "TEACHER" && actor.assignedOfferingIds.includes(offeringId);
}

export function learnerHasOffering(actor: Actor, offeringId: string): boolean {
  return actor.active && actor.role === "STUDENT" && actor.enrolledOfferingIds.includes(offeringId);
}

/// A meeting or mark already names its offering. Use that id. Only a missing
/// id falls back to the single-offering rule, and a group with two subjects
/// is refused.
export async function offeringForStoredRow(
  actor: Actor,
  row: { offeringId: string | null; sectionId: string },
  purpose: "attend" | "teach",
  db: OfferingDb = prisma,
): Promise<{ ok: true; offering: ResolvedOffering } | { ok: false; message: string }> {
  if (row.offeringId) {
    const found = await db.courseOffering.findUnique({
      where: { id: row.offeringId },
      select: offeringSelect,
    });
    if (!found || found.sectionId !== row.sectionId) return { ok: false, message: OFFERING_MISMATCH };
    const offering = toResolved(found);
    if (!allowsPurpose(actor, offering, purpose)) return { ok: false, message: refusalFor(actor, offering) };
    return { ok: true, offering };
  }
  const resolved = await resolveSectionOffering(row.sectionId, db);
  if (!resolved.ok) return resolved;
  if (!allowsPurpose(actor, resolved.offering, purpose)) {
    return { ok: false, message: refusalFor(actor, resolved.offering) };
  }
  return resolved;
}

function allowsPurpose(actor: Actor, offering: ResolvedOffering, purpose: "attend" | "teach"): boolean {
  if (!actor.active || !offering.active) return false;
  if (purpose === "teach") return teacherHasOffering(actor, offering.id) && actor.centerId === offering.centerId;
  if (actor.role === "CENTER_DIRECTOR") return actor.centerId === offering.centerId;
  return teacherHasOffering(actor, offering.id) && actor.centerId === offering.centerId;
}

function refusalFor(actor: Actor, offering: ResolvedOffering): string {
  if (actor.centerId !== offering.centerId && actor.role !== "ADMIN") return OTHER_CENTRE;
  return NOT_ASSIGNED;
}

export type OfferingPurpose = "teach" | "attend" | "learn" | "structure" | "note";

/// Checks a caller-supplied offering against its section, course, and role.
/// A mismatched id is rejected. An administrator can manage the catalogue
/// and still cannot read marks or private notes through this check.
export async function authorizeOffering(
  actor: Actor,
  input: { offeringId: string; sectionId?: string | null; courseId?: string | null },
  purpose: OfferingPurpose,
  db: OfferingDb = prisma,
): Promise<{ ok: true; offering: ResolvedOffering } | { ok: false; message: string }> {
  if (!actor.active) return { ok: false, message: NOT_ASSIGNED };
  const found = await db.courseOffering.findUnique({
    where: { id: input.offeringId },
    select: offeringSelect,
  });
  if (!found) return { ok: false, message: OFFERING_NOT_FOUND };
  if (input.sectionId && input.sectionId !== found.sectionId) return { ok: false, message: OFFERING_MISMATCH };
  if (input.courseId && input.courseId !== found.courseId) return { ok: false, message: OFFERING_MISMATCH };
  const offering = toResolved(found);
  if (purpose === "structure") {
    if (actor.role === "ADMIN") return { ok: true, offering };
    if (actor.role === "CENTER_DIRECTOR" && actor.centerId === offering.centerId) return { ok: true, offering };
    return { ok: false, message: actor.centerId === offering.centerId ? NOT_ASSIGNED : OTHER_CENTRE };
  }
  if (!offering.active && purpose !== "note") return { ok: false, message: NOT_ASSIGNED };
  if (actor.role !== "ADMIN" && actor.centerId !== offering.centerId) return { ok: false, message: OTHER_CENTRE };
  if (purpose === "learn") {
    if (!learnerHasOffering(actor, offering.id)) return { ok: false, message: NOT_ASSIGNED };
    return { ok: true, offering };
  }
  if (purpose === "note") {
    if (actor.role === "CENTER_DIRECTOR" && actor.centerId === offering.centerId) return { ok: true, offering };
    if (teacherHasOffering(actor, offering.id) && offering.active) return { ok: true, offering };
    return { ok: false, message: NOT_ASSIGNED };
  }
  if (purpose === "teach") {
    if (teacherHasOffering(actor, offering.id)) return { ok: true, offering };
    return { ok: false, message: NOT_ASSIGNED };
  }
  if (actor.role === "CENTER_DIRECTOR") return { ok: true, offering };
  if (teacherHasOffering(actor, offering.id)) return { ok: true, offering };
  return { ok: false, message: NOT_ASSIGNED };
}

/// Course-wide materials have no section and no offering. An offering id limits
/// a file to that subject. A section id with no offering is an older group file
/// and stays with that group. The course-match check then runs in canReadResource.
export function resourceReadFilter(actor: Actor): Prisma.ResourceWhereInput {
  if (actor.role === "CENTER_DIRECTOR") return {};
  if (actor.role === "TEACHER") {
    return {
      OR: [
        {
          offeringId: null,
          sectionId: null,
          course: { offerings: { some: { id: { in: actor.assignedOfferingIds }, active: true } } },
        },
        { offeringId: { in: actor.assignedOfferingIds } },
        // An older group file stays with the groups this teacher is assigned to.
        // The course match is checked again in canReadResource.
        { offeringId: null, sectionId: { in: actor.assignedSectionIds } },
      ],
    };
  }
  if (actor.role === "STUDENT") {
    return {
      OR: [
        {
          offeringId: null,
          sectionId: null,
          course: { offerings: { some: { id: { in: actor.enrolledOfferingIds }, active: true } } },
        },
        { offeringId: { in: actor.enrolledOfferingIds } },
        { offeringId: null, sectionId: { in: actor.enrolledSectionIds } },
      ],
    };
  }
  return { id: { in: [] } };
}

export function storedOfferingFilter(actor: Actor): { offeringId: { in: string[] } } | Record<string, never> {
  if (actor.role === "TEACHER") return { offeringId: { in: actor.assignedOfferingIds } };
  if (actor.role === "STUDENT") return { offeringId: { in: actor.enrolledOfferingIds } };
  return {};
}
