import { prisma } from "../db";
import { canManageCourse, type Actor } from "../auth/permissions";

// Directors and administrators review meetings that already exist. This does
// not create a second timetable and does not change the overlap locks. A phone
// on a weak connection loads a short window, not every meeting the centre has
// ever held.

type Db = typeof prisma;

export type TimetableReviewRow = {
  id: string;
  label: string;
  courseTitle: string;
  sectionName: string;
  offeringId: string | null;
  teachers: string;
  startsAt: string;
  endsAt: string;
  status: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function statusLabel(status: string): string {
  if (status === "HELD") return "Held";
  if (status === "CANCELLED") return "Cancelled";
  return "Scheduled";
}

export async function reviewTimetable(
  actor: Actor,
  filter: { courseId?: string | null },
  db: Db = prisma,
): Promise<TimetableReviewRow[] | null> {
  if (actor.role !== "ADMIN" && actor.role !== "CENTER_DIRECTOR") return null;
  const courseId = filter.courseId?.trim() || undefined;
  if (courseId) {
    const course = await db.course.findUnique({ where: { id: courseId }, select: { centerId: true } });
    if (!course || !canManageCourse(actor, course.centerId)) return [];
  }

  const now = Date.now();
  const from = new Date(now - 14 * DAY_MS);
  const to = new Date(now + 28 * DAY_MS);
  const today = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()));

  const rows = await db.classSession.findMany({
    where: {
      startsAt: { gte: from, lte: to },
      ...(actor.role === "ADMIN" ? {} : { section: { centerId: actor.centerId } }),
      ...(courseId ? { OR: [{ offering: { courseId } }, { offeringId: null, section: { courseId } }] } : {}),
    },
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      status: true,
      offeringId: true,
      offering: {
        select: {
          id: true,
          course: { select: { title: true, centerId: true } },
          teachers: {
            where: { OR: [{ endsOn: null }, { endsOn: { gte: today } }] },
            select: { accessClosed: true, teacher: { select: { displayName: true } } },
            orderBy: { teacher: { displayName: "asc" } },
          },
        },
      },
      section: {
        select: {
          name: true,
          centerId: true,
          course: { select: { title: true } },
        },
      },
    },
    orderBy: { startsAt: "asc" },
    take: 200,
  });

  return rows
    .filter((row) => canManageCourse(actor, row.section.centerId))
    .map((row) => {
      const courseTitle = row.offering?.course.title ?? row.section.course?.title ?? "No subject linked";
      const teachers = row.offering
        ? row.offering.teachers
            .map((teacher) =>
              teacher.accessClosed ? `${teacher.teacher.displayName} (access closed)` : teacher.teacher.displayName,
            )
            .join(", ")
        : "";
      return {
        id: row.id,
        label: `${courseTitle} — ${row.section.name}`,
        courseTitle,
        sectionName: row.section.name,
        offeringId: row.offeringId,
        teachers: teachers || "No teacher assigned",
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        status: statusLabel(row.status),
      };
    });
}
