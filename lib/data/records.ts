import { prisma } from "../db";
import { resourceReadFilter } from "../auth/offering-access";
import {
  canReadContact,
  canReadLearner,
  canReadResource,
  canReadSection,
  legacyMatchForLearner,
  legacyMatchForTeacher,
  type Actor,
} from "../auth/permissions";
import { countDownloadableResources } from "../lms/resources";

type Db = typeof prisma;

export type ResourceView = {
  id: string;
  title: string;
  resourceType: string;
  externalUrl: string | null;
  mimeType: string | null;
  byteSize: number | null;
  fileStatus: "none" | "private";
  bodyText: string | null;
  sectionId: string | null;
  sectionName: string | null;
};

export type LearnerView = {
  id: string;
  learnerCode: string;
  displayName: string;
  ageBand: string;
  sections: { id: string; name: string }[];
  attendanceCount: number;
  gradeCount: number;
};

export type SectionLearner = {
  id: string;
  learnerCode: string;
  displayName: string;
  status: string;
};

export type SectionView = {
  id: string;
  name: string;
  courseTitle: string;
  resources: ResourceView[];
  downloadableCount: number;
  learners: SectionLearner[] | null;
};

export type AccountView = {
  id: string;
  role: string;
  email: string | null;
  displayName: string;
  learnerCode: string | null;
  active: boolean;
  centerId: string;
};

export type PrivateFileView = {
  id: string;
  title: string;
  mimeType: string | null;
  byteSize: number | null;
  message: string;
};

function toResourceView(row: {
  id: string;
  title: string;
  resourceType: string;
  externalUrl: string | null;
  mimeType: string | null;
  byteSize: number | null;
  storageKey: string | null;
  bodyText?: string | null;
  sectionId?: string | null;
  section?: { name: string } | null;
}): ResourceView {
  return {
    id: row.id,
    title: row.title,
    resourceType: row.resourceType,
    externalUrl: row.storageKey ? null : row.externalUrl,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    fileStatus: row.storageKey ? "private" : "none",
    bodyText: row.bodyText ?? null,
    sectionId: row.sectionId ?? null,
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

export async function readLearnerRecord(
  actor: Actor,
  learnerId: string,
  db: Db = prisma,
): Promise<LearnerView | null> {
  if (!actor.active || actor.role === "ADMIN" || actor.role === "PARENT") return null;

  const where =
    actor.role === "STUDENT"
      ? { id: learnerId, userId: actor.id }
      : actor.role === "TEACHER"
        ? {
            id: learnerId,
            centerId: actor.centerId,
            enrollments: { some: { sectionId: { in: actor.assignedSectionIds } } },
          }
        : actor.role === "CENTER_DIRECTOR"
          ? { id: learnerId, centerId: actor.centerId }
          : null;
  if (!where) return null;

  const row = await db.learnerProfile.findFirst({
    where,
    select: {
      id: true,
      userId: true,
      centerId: true,
      learnerCode: true,
      displayName: true,
      ageBand: true,
      enrollments: { select: { sectionId: true, section: { select: { id: true, name: true } } } },
      _count: { select: { attendanceRecords: true, gradeEntries: true } },
    },
  });
  if (!row) return null;
  if (
    !canReadLearner(actor, {
      id: row.id,
      userId: row.userId,
      centerId: row.centerId,
      sectionIds: row.enrollments.map((enrollment) => enrollment.sectionId),
    })
  ) {
    return null;
  }

  return {
    id: row.id,
    learnerCode: row.learnerCode,
    displayName: row.displayName,
    ageBand: row.ageBand,
    sections: row.enrollments.map((enrollment) => enrollment.section),
    attendanceCount: row._count.attendanceRecords,
    gradeCount: row._count.gradeEntries,
  };
}

export async function readLearnerContact(
  actor: Actor,
  learnerId: string,
  db: Db = prisma,
): Promise<{ phone: string | null } | null> {
  if (!actor.active || actor.role !== "CENTER_DIRECTOR") return null;
  const row = await db.learnerProfile.findFirst({
    where: { id: learnerId, centerId: actor.centerId },
    select: {
      id: true,
      userId: true,
      centerId: true,
      enrollments: { select: { sectionId: true } },
      contact: { select: { phoneE164: true } },
    },
  });
  if (!row) return null;
  if (
    !canReadContact(actor, {
      id: row.id,
      userId: row.userId,
      centerId: row.centerId,
      sectionIds: row.enrollments.map((enrollment) => enrollment.sectionId),
    })
  ) {
    return null;
  }
  return { phone: row.contact?.phoneE164 ?? null };
}

function offeringMaterials(
  actor: Actor,
  centerId: string,
  sectionId: string,
  offerings: {
    id: string;
    course: {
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
  }[],
): ResourceView[] {
  const seen = new Set<string>();
  const rows: ResourceView[] = [];
  for (const offering of offerings) {
    const visible = offering.course.resources
      .filter((resource) => resource.sectionId === null || resource.sectionId === sectionId)
      .filter((resource) => resource.offeringId === null || resource.offeringId === offering.id)
      .filter((resource) =>
        canReadResource(actor, {
          id: resource.id,
          centerId,
          sectionId: resource.sectionId,
          offeringId: resource.offeringId,
          courseSectionIds: offering.course.sections.map((section) => section.id),
          courseOfferingIds: offering.course.offerings.map((item) => item.id),
          legacyCourseMatch: legacyMatchForLearner({
            sectionId: resource.sectionId,
            offeringId: resource.offeringId,
            resourceCourseId: resource.courseId,
            sectionCourseId: resource.section?.courseId ?? null,
            courseOfferings: offering.course.offerings,
          }),
          legacyTeacherMatch: legacyMatchForTeacher({
            sectionId: resource.sectionId,
            offeringId: resource.offeringId,
            courseOfferings: offering.course.offerings,
            assignedOfferingIds: actor.assignedOfferingIds,
          }),
        }),
      )
      .map(toResourceView);
    for (const resource of visible) {
      if (seen.has(resource.id)) continue;
      seen.add(resource.id);
      rows.push(resource);
    }
  }
  return rows;
}

export async function readSectionRecord(
  actor: Actor,
  sectionId: string,
  db: Db = prisma,
): Promise<SectionView | null> {
  if (!actor.active || actor.role === "ADMIN" || actor.role === "PARENT") return null;
  const row = await db.section.findFirst({
    where: {
      AND: [
        { id: sectionId },
        { centerId: actor.centerId },
        ...(actor.role === "TEACHER" ? [{ id: { in: actor.assignedSectionIds } }] : []),
        ...(actor.role === "STUDENT"
          ? [{ enrollments: { some: { learnerId: actor.learnerId ?? "none", status: "ACTIVE" as const } } }]
          : []),
      ],
    },
    select: {
      id: true,
      name: true,
      centerId: true,
      course: {
        select: {
          title: true,
          centerId: true,
          sections: { select: { id: true } },
          offerings: { select: { id: true, sectionId: true, active: true } },
          resources: {
            where: resourceReadFilter(actor),
            select: resourceSelect,
            orderBy: { title: "asc" },
          },
        },
      },
      offerings: {
        where: { active: true },
        select: {
          id: true,
          course: {
            select: {
              title: true,
              sections: { select: { id: true } },
              offerings: { select: { id: true, sectionId: true, active: true } },
              resources: {
                where: resourceReadFilter(actor),
                select: resourceSelect,
                orderBy: { title: "asc" },
              },
            },
          },
        },
        orderBy: { course: { title: "asc" } },
      },
      enrollments: {
        select: {
          status: true,
          learner: { select: { id: true, learnerCode: true, displayName: true } },
        },
      },
    },
  });
  if (!row) return null;
  if (!canReadSection(actor, { id: row.id, centerId: row.centerId })) return null;
  if (actor.role === "TEACHER" && !actor.assignedSectionIds.includes(row.id)) return null;

  const course = row.course;
  const resources = course
    ? course.resources
        .filter((resource) =>
          canReadResource(actor, {
            id: resource.id,
            centerId: row.centerId,
            sectionId: resource.sectionId,
            offeringId: resource.offeringId,
            courseSectionIds: course.sections.map((section) => section.id),
            courseOfferingIds: course.offerings.map((offering) => offering.id),
            legacyCourseMatch: legacyMatchForLearner({
              sectionId: resource.sectionId,
              offeringId: resource.offeringId,
              resourceCourseId: resource.courseId,
              sectionCourseId: resource.section?.courseId ?? null,
              courseOfferings: course.offerings,
            }),
            legacyTeacherMatch: legacyMatchForTeacher({
              sectionId: resource.sectionId,
              offeringId: resource.offeringId,
              courseOfferings: course.offerings,
              assignedOfferingIds: actor.assignedOfferingIds,
            }),
          }),
        )
        .map(toResourceView)
    : offeringMaterials(actor, row.centerId, row.id, row.offerings);
  const courseTitle = course?.title
    ?? (row.offerings.length === 1 ? row.offerings[0]?.course.title : null)
    ?? (row.offerings.length > 1 ? row.offerings.map((offering) => offering.course.title).join(", ") : "No subject linked yet");

  return {
    id: row.id,
    name: row.name,
    courseTitle,
    resources,
    downloadableCount: countDownloadableResources(resources),
    learners:
      actor.role === "STUDENT"
        ? null
        : row.enrollments.map((enrollment) => ({
            id: enrollment.learner.id,
            learnerCode: enrollment.learner.learnerCode,
            displayName: enrollment.learner.displayName,
            status: enrollment.status,
          })),
  };
}

export async function readResourceRecord(
  actor: Actor,
  resourceId: string,
  db: Db = prisma,
): Promise<ResourceView | null> {
  const row = await loadResource(actor, resourceId, db);
  if (!row) return null;
  return toResourceView(row);
}

export async function readPrivateFile(
  actor: Actor,
  resourceId: string,
  db: Db = prisma,
): Promise<PrivateFileView | null> {
  const row = await loadResource(actor, resourceId, db);
  if (!row?.storageKey) return null;
  return {
    id: row.id,
    title: row.title,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    message: "This file stays in private storage. The app does not give out a public link.",
  };
}

async function loadResource(actor: Actor, resourceId: string, db: Db) {
  if (!actor.active || actor.role === "ADMIN" || actor.role === "PARENT") return null;
  const row = await db.resource.findFirst({
    where: {
      id: resourceId,
      course: { centerId: actor.centerId },
      ...resourceReadFilter(actor),
    },
    select: {
      ...resourceSelect,
      course: {
        select: {
          centerId: true,
          sections: { select: { id: true } },
          offerings: { select: { id: true, sectionId: true, active: true } },
        },
      },
    },
  });
  if (!row) return null;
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
  return row;
}

export async function listAccounts(actor: Actor, db: Db = prisma): Promise<AccountView[] | null> {
  if (!actor.active || (actor.role !== "ADMIN" && actor.role !== "CENTER_DIRECTOR")) return null;
  const rows = await db.user.findMany({
    where: actor.role === "ADMIN" ? {} : { centerId: actor.centerId },
    select: {
      id: true,
      role: true,
      email: true,
      displayName: true,
      active: true,
      centerId: true,
      learnerProfile: { select: { learnerCode: true, displayName: true } },
    },
    orderBy: [{ role: "asc" }, { email: "asc" }],
  });
  return rows.map((row) => ({
    id: row.id,
    role: row.role,
    email: row.email,
    displayName: row.learnerProfile?.displayName ?? row.displayName ?? "Account",
    learnerCode: row.learnerProfile?.learnerCode ?? null,
    active: row.active,
    centerId: row.centerId,
  }));
}

export async function readCenterSummary(actor: Actor, db: Db = prisma) {
  if (!actor.active || actor.role !== "CENTER_DIRECTOR") return null;
  const center = await db.center.findFirst({
    where: { id: actor.centerId },
    select: { id: true, name: true, code: true },
  });
  if (!center) return null;
  const [learnerCount, sectionCount] = await Promise.all([
    db.learnerProfile.count({ where: { centerId: actor.centerId } }),
    db.section.count({ where: { centerId: actor.centerId } }),
  ]);
  return { ...center, learnerCount, sectionCount };
}

export async function listAssignedSections(actor: Actor, db: Db = prisma) {
  if (!actor.active || actor.role !== "TEACHER") return [];
  const rows = await db.section.findMany({
    where: { id: { in: actor.assignedSectionIds }, centerId: actor.centerId },
    select: { id: true, name: true, course: { select: { title: true } } },
    orderBy: { name: "asc" },
  });
  return rows.map((row) => ({ id: row.id, name: row.name, course: { title: row.course?.title ?? "No subject yet" } }));
}
