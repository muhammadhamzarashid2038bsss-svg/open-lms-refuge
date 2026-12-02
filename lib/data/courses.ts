import { Prisma, type ResourceType, type Semester } from "../../generated/prisma/client";
import { prisma } from "../db";
import {
  canBrowseCourses,
  canManageCourse,
  canManageResource,
  canReadResource,
  canReadSection,
  legacyMatchForLearner,
  legacyMatchForTeacher,
  type Actor,
} from "../auth/permissions";
import { OFFERING_INACTIVE, resolveSectionOffering, resourceReadFilter } from "../auth/offering-access";
import { countDownloadableResources, validateResourcePayload, type ResourceTypeName } from "../lms/resources";
import { isCurrentAssignment } from "../auth/assignments";
import { clockOfInstant, formatShortDate, localDateOfInstant } from "../lms/timetable";
import { isCourseResourceKey } from "../storage/course-file-rules";
import { storageFromEnv } from "../storage/s3";
import type { StorageAdapter } from "../storage/types";
import type { ResourceView } from "./records";

// Shown on the course page when Remove is refused. A class session stores
// linkedResourceId with ON DELETE RESTRICT, so the database will not remove
// the material while a timetable still points at it. Teachers unlink it from
// Weekly timetable → Change this class → Lesson or audio.
export const RESOURCE_IN_USE_MESSAGE =
  "This material is currently linked to one or more timetable sessions. Remove or replace those timetable links before deleting it.";

const FILE_REMOVE_FAILED = "The file could not be removed. Try again.";

type Db = typeof prisma;

export type CourseListItem = {
  id: string;
  title: string;
  code: string;
  academicYear: number;
  semester: string;
  sectionCount: number;
};

export type CourseOfferingLink = {
  id: string;
  active: boolean;
  sectionId: string;
  sectionName: string;
  label: string;
};

export type CourseDetail = {
  id: string;
  centerId: string;
  title: string;
  code: string;
  academicYear: number;
  semester: string;
  summary: string | null;
  sections: { id: string; name: string }[];
  offerings: CourseOfferingLink[];
  resources: ResourceView[];
  downloadableCount: number;
};

function toResourceRow(row: {
  id: string;
  title: string;
  resourceType: string;
  externalUrl: string | null;
  mimeType: string | null;
  byteSize: number | null;
  storageKey: string | null;
  bodyText: string | null;
  sectionId: string | null;
  section: { name: string } | null;
}): ResourceView {
  return {
    id: row.id,
    title: row.title,
    resourceType: row.resourceType,
    externalUrl: row.storageKey ? null : row.externalUrl,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    fileStatus: row.storageKey ? "private" : "none",
    bodyText: row.bodyText,
    sectionId: row.sectionId,
    sectionName: row.section?.name ?? null,
  };
}

const resourceSelect = {
  id: true,
  title: true,
  resourceType: true,
  externalUrl: true,
  mimeType: true,
  byteSize: true,
  storageKey: true,
  bodyText: true,
  sectionId: true,
  offeringId: true,
  courseId: true,
  section: { select: { name: true, courseId: true } },
} as const;

function catalogueFilter(actor: Actor) {
  if (actor.role === "ADMIN") return {};
  if (actor.role === "CENTER_DIRECTOR") return { centerId: actor.centerId };
  return {
    centerId: actor.centerId,
    OR: [
      { sections: { some: { id: { in: actor.assignedSectionIds } } } },
      { offerings: { some: { id: { in: actor.assignedOfferingIds } } } },
    ],
  };
}

export async function listCourses(actor: Actor, db: Db = prisma): Promise<CourseListItem[] | null> {
  if (!canBrowseCourses(actor)) return null;

  const rows = await db.course.findMany({
    where: catalogueFilter(actor),
    select: {
      id: true,
      title: true,
      code: true,
      academicYear: true,
      semester: true,
      _count: { select: { offerings: true } },
    },
    orderBy: [{ academicYear: "desc" }, { semester: "asc" }, { title: "asc" }],
  });

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    code: row.code,
    academicYear: row.academicYear,
    semester: row.semester,
    sectionCount: row._count.offerings,
  }));
}

export async function readCourse(actor: Actor, courseId: string, db: Db = prisma): Promise<CourseDetail | null> {
  if (!canBrowseCourses(actor)) return null;

  const row = await db.course.findFirst({
    where: { id: courseId, ...catalogueFilter(actor) },
    select: {
      id: true,
      title: true,
      code: true,
      academicYear: true,
      semester: true,
      summary: true,
      centerId: true,
      sections: { select: { id: true, name: true }, orderBy: { name: "asc" } },
      offerings: {
        select: {
          id: true,
          active: true,
          section: { select: { id: true, name: true } },
        },
        orderBy: { section: { name: "asc" } },
      },
      resources: { select: resourceSelect, orderBy: { title: "asc" } },
    },
  });
  if (!row) return null;
  if (actor.role !== "TEACHER" && !canManageCourse(actor, row.centerId) && actor.role !== "ADMIN") return null;
  if (actor.role === "TEACHER" && row.centerId !== actor.centerId) return null;

  const courseSectionIds = row.sections.map((section) => section.id);
  const courseOfferingIds = row.offerings.map((offering) => offering.id);
  const resources = row.resources
    .filter((resource) =>
      canReadResource(actor, {
        id: resource.id,
        centerId: row.centerId,
        sectionId: resource.sectionId,
        offeringId: resource.offeringId,
        courseSectionIds,
        courseOfferingIds,
        legacyTeacherMatch: legacyMatchForTeacher({
          sectionId: resource.sectionId,
          offeringId: resource.offeringId,
          courseOfferings: row.offerings.map((offering) => ({
            id: offering.id,
            sectionId: offering.section.id,
            active: offering.active,
          })),
          assignedOfferingIds: actor.assignedOfferingIds,
        }),
      }),
    )
    .map(toResourceRow);

  return {
    id: row.id,
    centerId: row.centerId,
    title: row.title,
    code: row.code,
    academicYear: row.academicYear,
    semester: row.semester,
    summary: row.summary,
    sections: row.sections,
    offerings: row.offerings.map((offering) => ({
      id: offering.id,
      active: offering.active,
      sectionId: offering.section.id,
      sectionName: offering.section.name,
      label: `${row.title} — ${offering.section.name}`,
    })),
    resources,
    downloadableCount: countDownloadableResources(resources),
  };
}

export type CreateCourseInput = {
  title: string;
  code: string;
  academicYear: number;
  semester: Semester;
  summary?: string | null;
  firstSectionName?: string | null;
  /// Empty uses the signed-in person's own centre. A director cannot name another centre.
  centerId?: string | null;
};

export async function createCourse(
  actor: Actor,
  input: CreateCourseInput,
  db: Db = prisma,
): Promise<{ ok: true; courseId: string } | { ok: false; message: string }> {
  const centerId = (input.centerId ?? "").trim() || actor.centerId;
  if (!canManageCourse(actor, centerId)) return { ok: false, message: "You cannot create courses here." };

  const title = input.title.trim();
  const code = input.code.trim().toUpperCase();
  if (title.length < 3) return { ok: false, message: "Course name needs at least 3 characters." };
  if (!/^[A-Z0-9-]{2,12}$/.test(code)) {
    return { ok: false, message: "Course code uses letters, numbers, and dashes (2–12 characters)." };
  }
  if (input.academicYear < 2020 || input.academicYear > 2100) {
    return { ok: false, message: "Pick a sensible academic year." };
  }

  const sectionName = (input.firstSectionName ?? "").trim();
  if (sectionName.length > 0 && sectionName.length < 2) {
    return { ok: false, message: "Section name is too short." };
  }

  try {
    const course = await db.$transaction(async (tx) => {
      const created = await tx.course.create({
        data: {
          centerId,
          title,
          code,
          academicYear: input.academicYear,
          semester: input.semester,
          summary: input.summary?.trim() || null,
        },
      });
      if (sectionName) {
        await tx.section.create({
          data: { courseId: created.id, name: sectionName },
        });
      }
      return created;
    });
    return { ok: true, courseId: course.id };
  } catch {
    return { ok: false, message: "That course code already exists for this year and semester." };
  }
}

export async function updateCourse(
  actor: Actor,
  courseId: string,
  input: { title: string; code: string; academicYear: number; semester: Semester; summary?: string | null },
  db: Db = prisma,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const course = await db.course.findUnique({ where: { id: courseId }, select: { id: true, centerId: true } });
  if (!course || !canManageCourse(actor, course.centerId)) return { ok: false, message: "Course not found." };

  const title = input.title.trim();
  const code = input.code.trim().toUpperCase();
  if (title.length < 3) return { ok: false, message: "Course name needs at least 3 characters." };
  if (!/^[A-Z0-9-]{2,12}$/.test(code)) {
    return { ok: false, message: "Course code uses letters, numbers, and dashes (2–12 characters)." };
  }
  if (input.academicYear < 2020 || input.academicYear > 2100) {
    return { ok: false, message: "Pick a sensible academic year." };
  }

  try {
    await db.course.update({
      where: { id: course.id },
      data: {
        title,
        code,
        academicYear: input.academicYear,
        semester: input.semester,
        summary: input.summary?.trim() || null,
      },
    });
    return { ok: true };
  } catch {
    return { ok: false, message: "That course code already exists for this year and semester." };
  }
}

export async function createSection(
  actor: Actor,
  courseId: string,
  name: string,
  db: Db = prisma,
): Promise<{ ok: true; sectionId: string } | { ok: false; message: string }> {
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { id: true, centerId: true },
  });
  if (!course || !canManageCourse(actor, course.centerId)) {
    return { ok: false, message: "Course not found." };
  }

  const trimmed = name.trim();
  if (trimmed.length < 2) return { ok: false, message: "Section name needs at least 2 characters." };

  try {
    const section = await db.$transaction(async (tx) => {
      return tx.section.create({ data: { courseId: course.id, name: trimmed } });
    });
    return { ok: true, sectionId: section.id };
  } catch {
    return { ok: false, message: "That section name already exists in this course." };
  }
}

export type CreateResourceInput = {
  courseId: string;
  sectionId?: string | null;
  offeringId?: string | null;
  title: string;
  resourceType: ResourceTypeName;
  externalUrl?: string | null;
  bodyText?: string | null;
  storageKey?: string | null;
  mimeType?: string | null;
  byteSize?: number | null;
  checksumSha256?: string | null;
};

export async function createResource(
  actor: Actor,
  input: CreateResourceInput,
  db: Db = prisma,
): Promise<{ ok: true; resourceId: string } | { ok: false; message: string }> {
  // A PDF or MP3 becomes a resource only after the stored object is checked.
  // This path is for links and reading lists. A typed storage key is not accepted.
  if (input.resourceType === "PDF" || input.resourceType === "AUDIO") {
    return { ok: false, message: "Add a PDF or MP3 with the file control. A storage key cannot be typed in." };
  }
  const course = await db.course.findUnique({
    where: { id: input.courseId },
    select: { id: true, centerId: true, sections: { select: { id: true } }, offerings: { select: { id: true } } },
  });
  if (!course) return { ok: false, message: "Course not found." };
  if (actor.role === "TEACHER" && course.centerId !== actor.centerId) return { ok: false, message: "Course not found." };
  if (actor.role !== "TEACHER" && !canManageCourse(actor, course.centerId)) {
    return { ok: false, message: "Course not found." };
  }

  const courseSectionIds = course.sections.map((section) => section.id);
  let sectionId = input.sectionId?.trim() ? input.sectionId.trim() : null;
  let offeringId: string | null = null;
  const requestedOfferingId = input.offeringId?.trim() ? input.offeringId.trim() : null;
  if (requestedOfferingId) {
    // The offering carries the course and the group. A course-less group is
    // not listed on the course row, so the old section.courseId match is not
    // required when the offering itself names this course.
    const offering = await db.courseOffering.findUnique({
      where: { id: requestedOfferingId },
      select: { id: true, sectionId: true, courseId: true, active: true, section: { select: { centerId: true } } },
    });
    if (!offering || offering.courseId !== course.id || offering.section.centerId !== course.centerId) {
      return { ok: false, message: "That subject was not found." };
    }
    if (sectionId && sectionId !== offering.sectionId) {
      return { ok: false, message: "That subject does not belong to this group or course." };
    }
    if (!offering.active) return { ok: false, message: OFFERING_INACTIVE };
    if (actor.role === "TEACHER" && !actor.assignedOfferingIds.includes(offering.id)) {
      return { ok: false, message: "You cannot add materials for that section." };
    }
    sectionId = offering.sectionId;
    offeringId = offering.id;
  } else if (sectionId) {
    if (!courseSectionIds.includes(sectionId)) {
      return { ok: false, message: "That section does not belong to this course." };
    }
    // A section-only save can name a subject only when the group has exactly one.
    // The id is stored here so the row does not depend on the database guessing later.
    const resolved = await resolveSectionOffering(sectionId, db);
    if (!resolved.ok) return { ok: false, message: resolved.message };
    if (!resolved.offering.active) return { ok: false, message: OFFERING_INACTIVE };
    offeringId = resolved.offering.id;
    if (actor.role === "TEACHER" && !actor.assignedOfferingIds.includes(offeringId)) {
      return { ok: false, message: "You cannot add materials for that section." };
    }
  }

  const scope = {
    id: "new",
    centerId: course.centerId,
    sectionId,
    offeringId,
    courseSectionIds,
    courseOfferingIds: course.offerings.map((offering) => offering.id),
  };
  if (!canManageResource(actor, scope)) {
    return { ok: false, message: "You cannot add materials for that section." };
  }

  const title = input.title.trim();
  if (title.length < 3) return { ok: false, message: "Title needs at least 3 characters." };

  const payloadCheck = validateResourcePayload({
    resourceType: input.resourceType,
    externalUrl: input.externalUrl,
    bodyText: input.bodyText,
    storageKey: input.storageKey,
    mimeType: input.mimeType,
    byteSize: input.byteSize,
    checksumSha256: input.checksumSha256,
  });
  if (!payloadCheck.ok) return { ok: false, message: payloadCheck.message };

  const linkTypes = new Set(["TEXTBOOK_LINK", "VIDEO_LINK", "WEB_LINK"]);

  const resource = await db.$transaction(async (tx) => {
    return tx.resource.create({
      data: {
        courseId: course.id,
        sectionId,
        offeringId,
        createdById: actor.id,
        title,
        resourceType: input.resourceType as ResourceType,
        externalUrl: linkTypes.has(input.resourceType) ? input.externalUrl!.trim() : null,
        bodyText: input.resourceType === "TEXT" ? input.bodyText!.trim() : null,
        storageKey: null,
        mimeType: null,
        byteSize: null,
        checksumSha256: null,
      },
    });
  });

  return { ok: true, resourceId: resource.id };
}

type DeleteFailure = { ok: false; message: string; reason: "missing" | "linked" | "storage" };

type LinkedClass = {
  title: string;
  startsAt: Date;
  sectionName: string;
  timeZone: string;
};

function linkedClassLabel(session: LinkedClass): string {
  const day = localDateOfInstant(session.startsAt, session.timeZone);
  const date = day ? formatShortDate(day) : session.startsAt.toISOString().slice(0, 10);
  return `${session.sectionName}: ${session.title} (${date})`;
}

function linkedMessage(sessions: LinkedClass[]): string {
  const shown = sessions.slice(0, 5).map(linkedClassLabel);
  const extra = sessions.length > shown.length ? `, and ${sessions.length - shown.length} more` : "";
  return `${RESOURCE_IN_USE_MESSAGE} Linked classes: ${shown.join("; ")}${extra}.`;
}

async function classesUsingResource(db: Db, resourceId: string): Promise<LinkedClass[]> {
  const rows = await db.classSession.findMany({
    where: { linkedResourceId: resourceId },
    orderBy: { startsAt: "asc" },
    select: {
      title: true,
      startsAt: true,
      section: {
        select: {
          name: true,
          center: { select: { timezone: true } },
        },
      },
    },
  });
  return rows.map((row) => ({
    title: row.title,
    startsAt: row.startsAt,
    sectionName: row.section.name,
    timeZone: row.section.center.timezone,
  }));
}

export async function deleteResource(
  actor: Actor,
  resourceId: string,
  db: Db = prisma,
  // Undefined uses the configured bucket. Tests pass a stand-in so they never
  // call Backblaze. Null means storage is unavailable.
  storage: Pick<StorageAdapter, "delete"> | null | undefined = undefined,
): Promise<{ ok: true } | DeleteFailure> {
  const row = await db.resource.findFirst({
    where: { id: resourceId, course: { centerId: actor.centerId } },
    select: {
      id: true,
      storageKey: true,
      course: { select: { centerId: true, sections: { select: { id: true } }, offerings: { select: { id: true } } } },
      sectionId: true,
      offeringId: true,
    },
  });
  if (!row) return { ok: false, reason: "missing", message: "Resource not found." };

  const courseSectionIds = row.course.sections.map((section) => section.id);
  if (
    !canManageResource(actor, {
      id: row.id,
      centerId: row.course.centerId,
      sectionId: row.sectionId,
      offeringId: row.offeringId,
      courseSectionIds,
      courseOfferingIds: row.course.offerings.map((offering) => offering.id),
    })
  ) {
    return { ok: false, reason: "missing", message: "Resource not found." };
  }

  // Check the timetable before touching the bucket. Deleting the file first
  // would leave the course row in place when the database refuses the delete,
  // and the class would point at a missing file.
  const linked = await classesUsingResource(db, row.id);
  if (linked.length > 0) return { ok: false, reason: "linked", message: linkedMessage(linked) };

  // Only a server-minted course file is removed. Homework lives under
  // submissions/ and demo stand-ins live under private/demo/. Neither is a
  // course-resources key, so this delete cannot reach them.
  const courseKey = row.storageKey && isCourseResourceKey(row.storageKey) ? row.storageKey : null;
  if (courseKey) {
    const bucket = storage === undefined ? storageFromEnv() : storage;
    if (!bucket) return { ok: false, reason: "storage", message: FILE_REMOVE_FAILED };
    try {
      await bucket.delete(courseKey);
    } catch {
      return { ok: false, reason: "storage", message: FILE_REMOVE_FAILED };
    }
  }

  try {
    await db.resource.delete({ where: { id: row.id } });
  } catch (error) {
    // A class can be linked in the moment between the check and this delete.
    // Say why, instead of showing the database error. The file may already
    // have been removed in that rare case; the row stays until the link is gone.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      const again = await classesUsingResource(db, row.id);
      return {
        ok: false,
        reason: "linked",
        message: again.length > 0 ? linkedMessage(again) : RESOURCE_IN_USE_MESSAGE,
      };
    }
    throw error;
  }
  return { ok: true };
}

export async function readResourceObject(actor: Actor, resourceId: string, db: Db = prisma) {
  if (!actor.active || actor.role === "ADMIN") return null;

  const row = await db.resource.findFirst({
    where: {
      id: resourceId,
      course: { centerId: actor.centerId },
      ...resourceReadFilter(actor),
      storageKey: { not: null },
    },
    select: {
      id: true,
      title: true,
      resourceType: true,
      mimeType: true,
      byteSize: true,
      checksumSha256: true,
      storageKey: true,
      sectionId: true,
      offeringId: true,
      courseId: true,
      section: { select: { courseId: true } },
      course: {
        select: {
          centerId: true,
          sections: { select: { id: true } },
          offerings: { select: { id: true, sectionId: true, active: true } },
        },
      },
    },
  });
  if (!row?.storageKey) return null;
  if (
    !canReadResource(actor, {
      id: row.id,
      centerId: row.course.centerId,
      sectionId: row.sectionId,
      offeringId: row.offeringId,
      courseSectionIds: row.course.sections.map((section) => section.id),
      courseOfferingIds: row.course.offerings.map((offering) => offering.id),
      legacyCourseMatch: legacyMatchForLearner({
        sectionId: row.sectionId,
        offeringId: row.offeringId,
        resourceCourseId: row.courseId,
        sectionCourseId: row.section?.courseId ?? null,
        courseOfferings: row.course.offerings,
      }),
      legacyTeacherMatch: legacyMatchForTeacher({
        sectionId: row.sectionId,
        offeringId: row.offeringId,
        courseOfferings: row.course.offerings,
        assignedOfferingIds: actor.assignedOfferingIds,
      }),
    })
  ) {
    return null;
  }
  if (row.resourceType !== "PDF" && row.resourceType !== "AUDIO") return null;

  return {
    title: row.title,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    checksumSha256: row.checksumSha256,
    storageKey: row.storageKey,
  };
}

export async function readResourceForDownload(actor: Actor, resourceId: string, db: Db = prisma) {
  const row = await readResourceObject(actor, resourceId, db);
  if (!row) return null;
  return {
    title: row.title,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    checksumSha256: row.checksumSha256,
  };
}

const NO_SUBJECT_YET = "No subject linked yet";

function learnerCourseSelect(actor: Actor) {
  return {
    title: true,
    academicYear: true,
    semester: true,
    sections: { select: { id: true } },
    offerings: { select: { id: true, sectionId: true, active: true } },
    resources: {
      where: resourceReadFilter(actor),
      select: resourceSelect,
      orderBy: { title: "asc" as const },
    },
  };
}

type LearnerCourseBundle = {
  title: string;
  academicYear: number;
  semester: string;
  sections: { id: string }[];
  offerings: { id: string; sectionId: string; active: boolean }[];
  resources: {
    id: string;
    title: string;
    resourceType: string;
    externalUrl: string | null;
    mimeType: string | null;
    byteSize: number | null;
    storageKey: string | null;
    bodyText: string | null;
    sectionId: string | null;
    offeringId: string | null;
    courseId: string;
    section: { name: string; courseId: string | null } | null;
  }[];
};

type LearnerOfferingRow = {
  id: string;
  active: boolean;
  course: LearnerCourseBundle;
};

export type LearnerSectionView = {
  id: string;
  name: string;
  courseTitle: string;
  academicYear: number | null;
  semester: string | null;
  activeOfferings: {
    id: string;
    courseTitle: string;
    teacherNames?: string[];
    nextClassLabel?: string | null;
  }[];
  resources: ResourceView[];
  downloadableCount: number;
};

function resourcesForLearner(
  actor: Actor,
  centerId: string,
  sectionId: string,
  resources: LearnerCourseBundle["resources"],
  courseSectionIds: string[],
  courseOfferings: LearnerCourseBundle["offerings"],
  restrictToSection: boolean,
): ResourceView[] {
  return resources
    .filter((resource) => !restrictToSection || resource.sectionId === null || resource.sectionId === sectionId)
    .filter((resource) =>
      canReadResource(actor, {
        id: resource.id,
        centerId,
        sectionId: resource.sectionId,
        offeringId: resource.offeringId,
        courseSectionIds,
        courseOfferingIds: courseOfferings.map((offering) => offering.id),
        legacyCourseMatch: legacyMatchForLearner({
          sectionId: resource.sectionId,
          offeringId: resource.offeringId,
          resourceCourseId: resource.courseId,
          sectionCourseId: resource.section?.courseId ?? null,
          courseOfferings,
        }),
      }),
    )
    .map(toResourceRow);
}

function offeringResources(
  actor: Actor,
  centerId: string,
  sectionId: string,
  offerings: LearnerOfferingRow[],
): ResourceView[] {
  const seen = new Set<string>();
  const rows: ResourceView[] = [];
  for (const offering of offerings) {
    if (!offering.active) continue;
    const visible = resourcesForLearner(
      actor,
      centerId,
      sectionId,
      offering.course.resources.filter((resource) => resource.offeringId === null || resource.offeringId === offering.id),
      offering.course.sections.map((row) => row.id),
      offering.course.offerings,
      true,
    );
    for (const resource of visible) {
      if (seen.has(resource.id)) continue;
      seen.add(resource.id);
      rows.push(resource);
    }
  }
  return rows;
}

/// The card keeps the legacy course label when the group still has one.
/// Otherwise the label comes from the active offerings. No offering is invented.
function learnerSubject(course: LearnerCourseBundle | null, offerings: LearnerOfferingRow[]) {
  const active = offerings.filter((offering) => offering.active);
  if (course) {
    return {
      courseTitle: course.title,
      academicYear: course.academicYear,
      semester: course.semester,
      activeOfferings: active.map((offering) => ({ id: offering.id, courseTitle: offering.course.title })),
    };
  }
  if (active.length === 1) {
    const only = active[0];
    return {
      courseTitle: only?.course.title ?? NO_SUBJECT_YET,
      academicYear: only?.course.academicYear ?? null,
      semester: only?.course.semester ?? null,
      activeOfferings: only ? [{ id: only.id, courseTitle: only.course.title }] : [],
    };
  }
  return {
    courseTitle: active.length > 0 ? active.map((offering) => offering.course.title).join(", ") : NO_SUBJECT_YET,
    academicYear: null,
    semester: null,
    activeOfferings: active.map((offering) => ({ id: offering.id, courseTitle: offering.course.title })),
  };
}

export async function listLearnerSections(actor: Actor, db: Db = prisma) {
  if (!actor.active || actor.role !== "STUDENT" || !actor.learnerId) return [];

  const enrollments = await db.enrollment.findMany({
    where: { learnerId: actor.learnerId, status: "ACTIVE", section: { centerId: actor.centerId } },
    select: {
      section: {
        select: {
          id: true,
          name: true,
          centerId: true,
          course: { select: learnerCourseSelect(actor) },
          offerings: {
            select: { id: true, active: true, course: { select: learnerCourseSelect(actor) } },
            orderBy: { course: { title: "asc" } },
          },
        },
      },
    },
    orderBy: { section: { name: "asc" } },
  });

  return enrollments.flatMap(({ section }) => {
    if (!canReadSection(actor, { id: section.id, centerId: section.centerId })) return [];
    const subject = learnerSubject(section.course, section.offerings);
    const resources = section.course
      ? resourcesForLearner(
          actor,
          section.centerId,
          section.id,
          section.course.resources,
          section.course.sections.map((row) => row.id),
          section.course.offerings,
          true,
        )
      : offeringResources(actor, section.centerId, section.id, section.offerings);
    return [{
      id: section.id,
      name: section.name,
      ...subject,
      resources,
      downloadableCount: countDownloadableResources(resources),
    }];
  });
}

function currentTeacherNames(
  teachers: {
    startsOn: Date;
    endsOn: Date | null;
    accessClosed: boolean;
    teacher: { displayName: string | null; active: boolean };
  }[],
  now: Date,
): string[] {
  const names: string[] = [];
  for (const row of teachers) {
    if (!row.teacher.active || !row.teacher.displayName) continue;
    if (!isCurrentAssignment(row.startsOn, row.endsOn, now, row.accessClosed)) continue;
    names.push(row.teacher.displayName);
  }
  return names;
}

function nextClassLabel(startsAt: Date | undefined, timeZone: string): string | null {
  if (!startsAt) return null;
  const day = localDateOfInstant(startsAt, timeZone);
  const clock = clockOfInstant(startsAt, timeZone);
  if (!day || !clock) return null;
  return `${formatShortDate(day)} at ${clock}`;
}

export async function readLearnerSection(actor: Actor, sectionId: string, db: Db = prisma, now = new Date()) {
  if (!actor.active || actor.role !== "STUDENT") return null;
  const section = await db.section.findFirst({
    where: {
      id: sectionId,
      centerId: actor.centerId,
      enrollments: { some: { learnerId: actor.learnerId ?? "none", status: "ACTIVE" } },
    },
    select: {
      id: true,
      name: true,
      centerId: true,
      center: { select: { timezone: true } },
      course: { select: learnerCourseSelect(actor) },
      offerings: {
        select: {
          id: true,
          active: true,
          course: { select: learnerCourseSelect(actor) },
          teachers: {
            select: {
              startsOn: true,
              endsOn: true,
              accessClosed: true,
              teacher: { select: { displayName: true, active: true } },
            },
          },
        },
        orderBy: { course: { title: "asc" } },
      },
    },
  });
  if (!section || !canReadSection(actor, { id: section.id, centerId: section.centerId })) return null;

  const subject = learnerSubject(section.course, section.offerings);
  const resources = section.course
    ? resourcesForLearner(
        actor,
        section.centerId,
        section.id,
        section.course.resources,
        section.course.sections.map((row) => row.id),
        section.course.offerings,
        false,
      )
    : offeringResources(actor, section.centerId, section.id, section.offerings);

  const activeIds = subject.activeOfferings.map((offering) => offering.id);
  const upcoming = activeIds.length === 0
    ? []
    : await db.classSession.findMany({
        where: {
          sectionId: section.id,
          offeringId: { in: activeIds },
          status: { not: "CANCELLED" },
          startsAt: { gte: now },
        },
        orderBy: { startsAt: "asc" },
        select: { offeringId: true, startsAt: true },
      });
  const nextByOffering = new Map<string, Date>();
  for (const row of upcoming) {
    if (row.offeringId && !nextByOffering.has(row.offeringId)) nextByOffering.set(row.offeringId, row.startsAt);
  }
  const teachersByOffering = new Map(section.offerings.map((offering) => [offering.id, currentTeacherNames(offering.teachers, now)]));

  return {
    id: section.id,
    name: section.name,
    ...subject,
    activeOfferings: subject.activeOfferings.map((offering) => ({
      ...offering,
      teacherNames: teachersByOffering.get(offering.id) ?? [],
      nextClassLabel: nextClassLabel(nextByOffering.get(offering.id), section.center.timezone),
    })),
    resources,
    downloadableCount: countDownloadableResources(resources),
  };
}
