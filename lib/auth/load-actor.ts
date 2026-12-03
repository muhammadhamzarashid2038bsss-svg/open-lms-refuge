import { prisma } from "../db";
import { isCurrentAssignment } from "./assignments";
import type { Actor, RoleName } from "./permissions";

type Database = {
  user: typeof prisma.user;
  courseOffering: typeof prisma.courseOffering;
};

export async function loadActor(userId: string, now = new Date(), db: Database = prisma): Promise<Actor | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      centerId: true,
      active: true,
      displayName: true,
      learnerProfile: {
        select: {
          id: true,
          displayName: true,
          enrollments: { where: { status: "ACTIVE" }, select: { sectionId: true } },
        },
      },
      // Offering rows are the teaching permission. Section rows stay in the
      // database for the current screens, and the mirror keeps a one-subject
      // group aligned. A group with two subjects is not granted both.
      offeringAssignments: {
        select: {
          offeringId: true,
          startsOn: true,
          endsOn: true,
          accessClosed: true,
          offering: { select: { sectionId: true, active: true } },
        },
      },
    },
  });
  if (!user || !user.active) return null;

  const currentOfferings =
    user.role === "TEACHER"
      ? user.offeringAssignments.filter(
          (row) => row.offering.active && isCurrentAssignment(row.startsOn, row.endsOn, now, row.accessClosed),
        )
      : [];
  const assignedOfferingIds = currentOfferings.map((row) => row.offeringId);
  const assignedSectionIds = [...new Set(currentOfferings.map((row) => row.offering.sectionId))];
  const enrolledSectionIds = user.learnerProfile?.enrollments.map((row) => row.sectionId) ?? [];
  const enrolledOfferings =
    user.role === "STUDENT" && enrolledSectionIds.length > 0
      ? await db.courseOffering.findMany({
          where: { sectionId: { in: enrolledSectionIds }, active: true },
          select: { id: true },
        })
      : [];

  return {
    id: user.id,
    role: user.role as RoleName,
    centerId: user.centerId,
    active: user.active,
    displayName: user.learnerProfile?.displayName ?? user.displayName ?? "Account",
    learnerId: user.learnerProfile?.id ?? null,
    assignedSectionIds,
    assignedOfferingIds,
    enrolledSectionIds,
    enrolledOfferingIds: enrolledOfferings.map((row) => row.id),
  };
}
