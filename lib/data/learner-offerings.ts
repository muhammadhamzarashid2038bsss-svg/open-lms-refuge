// A learner opens one subject at a time. Two subjects in the same group stay
// separate. Access comes from an active enrolment in that group's section and
// from the offering being active. A forged id is not enough.

import { canReadResource, legacyMatchForLearner, type Actor } from "../auth/permissions";
import { isCurrentAssignment } from "../auth/assignments";
import { prisma } from "../db";
import { listLearnerHomework, type LearnerHomeworkItem } from "./learner-homework";
import type { ResourceView } from "./records";
import { isDownloadableResource } from "../lms/resources";
import { clockOfInstant, dayBounds, formatShortDate, isUuid, localDateOfInstant } from "../lms/timetable";

type Db = typeof prisma;

export type LearnerOfferingClass = {
  id: string;
  title: string;
  whenLabel: string;
  statusLabel: string;
};

export type LearnerPaperTask = {
  id: string;
  title: string;
  kindLabel: string;
  dueLabel: string | null;
};

export type LearnerOfferingView = {
  id: string;
  courseId: string;
  sectionId: string;
  courseTitle: string;
  sectionName: string;
  label: string;
  teacherNames: string[];
  resources: ResourceView[];
  downloadableCount: number;
  classes: LearnerOfferingClass[];
  homework: LearnerHomeworkItem[];
  paperTasks: LearnerPaperTask[];
};

const STATUS_LABEL = {
  SCHEDULED: "Scheduled",
  HELD: "Held",
  CANCELLED: "Cancelled",
} as const;

function whenLabel(at: Date, timeZone: string): string | null {
  const day = localDateOfInstant(at, timeZone);
  const clock = clockOfInstant(at, timeZone);
  if (!day || !clock) return null;
  return `${formatShortDate(day)} at ${clock}`;
}

export async function readLearnerOffering(
  actor: Actor,
  offeringId: string,
  db: Db = prisma,
  now = new Date(),
): Promise<LearnerOfferingView | null> {
  if (!actor.active || actor.role !== "STUDENT" || !actor.learnerId || !isUuid(offeringId)) return null;
  if (!actor.enrolledOfferingIds.includes(offeringId)) return null;

  const row = await db.courseOffering.findFirst({
    where: {
      id: offeringId,
      active: true,
      section: {
        centerId: actor.centerId,
        enrollments: { some: { learnerId: actor.learnerId, status: "ACTIVE" } },
      },
      course: { centerId: actor.centerId },
    },
    select: {
      id: true,
      courseId: true,
      sectionId: true,
      course: { select: { id: true, title: true, centerId: true } },
      section: { select: { id: true, name: true, courseId: true, centerId: true, center: { select: { timezone: true } } } },
      teachers: {
        select: {
          startsOn: true,
          endsOn: true,
          accessClosed: true,
          teacher: { select: { displayName: true, active: true } },
        },
      },
    },
  });
  if (!row || row.course.centerId !== row.section.centerId) return null;
  if (!actor.enrolledSectionIds.includes(row.sectionId)) return null;

  const resources = await db.resource.findMany({
    where: {
      courseId: row.courseId,
      OR: [
        { offeringId: null, sectionId: null },
        { offeringId: row.id, sectionId: row.sectionId },
        // An older file named this group and this course, and was never given an
        // offering. This page is that one active subject, so the match is clear.
        { offeringId: null, sectionId: row.sectionId },
      ],
    },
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
      section: { select: { name: true } },
    },
    orderBy: { title: "asc" },
  });
  const visible: ResourceView[] = [];
  for (const resource of resources) {
    if (resource.offeringId && resource.offeringId !== row.id) continue;
    if (resource.sectionId && resource.sectionId !== row.sectionId) continue;
    const allowed = canReadResource(actor, {
      id: resource.id,
      centerId: row.section.centerId,
      sectionId: resource.sectionId,
      offeringId: resource.offeringId,
      courseSectionIds: [],
      courseOfferingIds: [row.id],
      legacyCourseMatch: legacyMatchForLearner({
        sectionId: resource.sectionId,
        offeringId: resource.offeringId,
        resourceCourseId: row.courseId,
        sectionCourseId: row.section.courseId,
        courseOfferings: [{ sectionId: row.sectionId, active: true }],
      }),
    });
    if (!allowed) continue;
    visible.push({
      id: resource.id,
      title: resource.title,
      resourceType: resource.resourceType,
      externalUrl: resource.storageKey ? null : resource.externalUrl,
      mimeType: resource.mimeType,
      byteSize: resource.byteSize,
      fileStatus: resource.storageKey ? "private" : "none",
      bodyText: resource.bodyText,
      sectionId: resource.sectionId,
      sectionName: resource.section?.name ?? null,
    });
  }

  const offeringCount = await db.courseOffering.count({ where: { sectionId: row.sectionId } });
  // A meeting with no offering is shown here only when this is the group's
  // only subject. A second subject would make that meeting ambiguous.
  const classWhere = offeringCount === 1
    ? { sectionId: row.sectionId, OR: [{ offeringId: row.id }, { offeringId: null }] }
    : { offeringId: row.id, sectionId: row.sectionId };
  const timeZone = row.section.center.timezone;
  // Cheap phones keep years of class rows. The subject page shows the current
  // centre day onward, nearest first, so old meetings cannot fill the limit.
  const today = localDateOfInstant(now, timeZone);
  const todayStart = today ? dayBounds(today, timeZone)?.start ?? null : null;
  const meetings = todayStart
    ? await db.classSession.findMany({
        where: { ...classWhere, startsAt: { gte: todayStart } },
        orderBy: { startsAt: "asc" },
        take: 12,
        select: { id: true, title: true, startsAt: true, status: true },
      })
    : [];
  const classes: LearnerOfferingClass[] = [];
  for (const meeting of meetings) {
    const label = whenLabel(meeting.startsAt, timeZone);
    if (!label) continue;
    classes.push({
      id: meeting.id,
      title: meeting.title,
      whenLabel: label,
      statusLabel: STATUS_LABEL[meeting.status],
    });
  }

  const homework = (await listLearnerHomework(actor, row.id)) ?? [];
  const paperRows = await db.assignment.findMany({
    where: {
      offeringId: row.id,
      sectionId: row.sectionId,
      kind: { in: ["PAPER", "IN_CLASS_EXAM"] },
      section: { centerId: actor.centerId },
    },
    orderBy: [{ dueAt: "asc" }, { title: "asc" }],
    select: { id: true, title: true, kind: true, dueAt: true },
  });
  const paperTasks = paperRows.map((task) => ({
    id: task.id,
    title: task.title,
    kindLabel: task.kind === "PAPER" ? "Hand this in on paper." : "This is done in class.",
    dueLabel: task.dueAt ? whenLabel(task.dueAt, timeZone) : null,
  }));

  const teacherNames = row.teachers.flatMap((teacher) => {
    if (!teacher.teacher.active || !teacher.teacher.displayName) return [];
    if (!isCurrentAssignment(teacher.startsOn, teacher.endsOn, now, teacher.accessClosed)) return [];
    return [teacher.teacher.displayName];
  });

  return {
    id: row.id,
    courseId: row.courseId,
    sectionId: row.sectionId,
    courseTitle: row.course.title,
    sectionName: row.section.name,
    label: `${row.course.title} — ${row.section.name}`,
    teacherNames,
    resources: visible,
    downloadableCount: visible.filter((resource) => isDownloadableResource(resource.resourceType, resource.fileStatus === "private")).length,
    classes,
    homework,
    paperTasks,
  };
}
