// A teacher works one subject at a time. Two subjects in the same learner
// group stay separate, because a shared group is not permission to teach
// every subject. The list uses the assignments already checked in loadActor:
// active offering, start date reached, end date still open, and access not closed.

import { canReadResource, type Actor } from "../auth/permissions";
import { prisma } from "../db";
import type { ResourceView } from "./records";
import { isDownloadableResource } from "../lms/resources";
import { isUuid } from "../lms/timetable";

export type AssignedOffering = {
  id: string;
  sectionId: string;
  courseId: string;
  courseTitle: string;
  sectionName: string;
  label: string;
};

export type TeachingOffering = AssignedOffering & {
  resources: ResourceView[];
  downloadableCount: number;
};

export function offeringLabel(courseTitle: string, sectionName: string): string {
  return `${courseTitle} — ${sectionName}`;
}

export async function listAssignedOfferings(actor: Actor): Promise<AssignedOffering[]> {
  if (!actor.active || actor.role !== "TEACHER" || actor.assignedOfferingIds.length === 0) return [];
  const rows = await prisma.courseOffering.findMany({
    where: { id: { in: actor.assignedOfferingIds }, active: true, section: { centerId: actor.centerId } },
    orderBy: [{ course: { title: "asc" } }, { section: { name: "asc" } }],
    select: {
      id: true,
      sectionId: true,
      courseId: true,
      course: { select: { title: true } },
      section: { select: { name: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    sectionId: row.sectionId,
    courseId: row.courseId,
    courseTitle: row.course.title,
    sectionName: row.section.name,
    label: offeringLabel(row.course.title, row.section.name),
  }));
}

export async function readAssignedOffering(actor: Actor, offeringId: string): Promise<TeachingOffering | null> {
  if (!actor.active || actor.role !== "TEACHER" || !isUuid(offeringId)) return null;
  if (!actor.assignedOfferingIds.includes(offeringId)) return null;
  const row = await prisma.courseOffering.findUnique({
    where: { id: offeringId },
    select: {
      id: true,
      sectionId: true,
      courseId: true,
      active: true,
      course: { select: { id: true, title: true, centerId: true } },
      section: { select: { id: true, name: true, centerId: true } },
    },
  });
  if (!row?.active || row.section.centerId !== actor.centerId || row.course.centerId !== actor.centerId) return null;
  const materials = await prisma.resource.findMany({
    where: {
      courseId: row.courseId,
      OR: [
        { offeringId: null, sectionId: null },
        { offeringId: row.id },
        // An older file for this group and this course, with no offering stored.
        { offeringId: null, sectionId: row.sectionId },
      ],
    },
    orderBy: { title: "asc" },
    select: {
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
      course: { select: { centerId: true } },
    },
  });
  const resources = materials.flatMap((material) => {
    const view: ResourceView = {
      id: material.id,
      title: material.title,
      resourceType: material.resourceType,
      externalUrl: material.externalUrl,
      mimeType: material.mimeType,
      byteSize: material.byteSize,
      fileStatus: material.storageKey ? "private" : "none",
      bodyText: material.bodyText,
      sectionId: material.sectionId,
      sectionName: material.offeringId ? row.section.name : null,
    };
    const allowed = canReadResource(actor, {
      id: material.id,
      centerId: material.course.centerId,
      sectionId: material.sectionId,
      offeringId: material.offeringId,
      courseSectionIds: [],
      courseOfferingIds: material.sectionId ? undefined : [row.id],
      legacyTeacherMatch:
        material.sectionId && !material.offeringId
          ? material.sectionId === row.sectionId && row.active && actor.assignedOfferingIds.includes(row.id)
          : undefined,
    });
    return allowed ? [view] : [];
  });
  return {
    id: row.id,
    sectionId: row.sectionId,
    courseId: row.courseId,
    courseTitle: row.course.title,
    sectionName: row.section.name,
    label: offeringLabel(row.course.title, row.section.name),
    resources,
    downloadableCount: resources.filter((resource) => isDownloadableResource(resource.resourceType, resource.fileStatus === "private")).length,
  };
}
