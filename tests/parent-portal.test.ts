import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setAccountActive } from "@/lib/auth/accounts";
import { loadActor } from "@/lib/auth/load-actor";
import type { Actor } from "@/lib/auth/permissions";
import { prisma } from "@/lib/db";
import { createParentAccount, linkGuardianChild, revokeGuardianLink } from "@/lib/data/guardians";
import { listParentChildren, readParentChild } from "@/lib/data/parent-portal";

const readyRows = await prisma.$queryRaw<{ ready: boolean }[]>`
  SELECT (
    to_regclass('public.guardian_links') IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM pg_enum
      JOIN pg_type ON pg_enum.enumtypid = pg_type.oid
      WHERE pg_type.typname = 'UserRole' AND pg_enum.enumlabel = 'PARENT'
    )
  ) AS ready
`;
const guardianReady = readyRows[0]?.ready === true;

function actor(id: string, role: Actor["role"], centerId: string): Actor {
  return {
    id,
    role,
    centerId,
    active: true,
    displayName: "Synthetic",
    learnerId: null,
    assignedSectionIds: [],
    assignedOfferingIds: [],
    enrolledSectionIds: [],
    enrolledOfferingIds: [],
  };
}

describe.skipIf(!guardianReady)("parent portal database", () => {
  const ids: { centers: string[]; users: string[] } = { centers: [], users: [] };
  let centerId = "";
  let otherCenterId = "";
  let directorId = "";
  let teacherId = "";
  let parentId = "";
  let secondParentId = "";
  let learnerId = "";
  let secondLearnerId = "";
  let foreignLearnerId = "";
  const childName = "SYNTHETIC_CHILD_NAME";

  beforeAll(async () => {
    const suffix = randomUUID().slice(0, 8);
    const center = await prisma.center.create({
      data: { name: `Parent portal ${suffix}`, code: `PP${suffix}`, timezone: "UTC" },
      select: { id: true },
    });
    const other = await prisma.center.create({
      data: { name: `Other portal ${suffix}`, code: `PO${suffix}`, timezone: "UTC" },
      select: { id: true },
    });
    centerId = center.id;
    otherCenterId = other.id;
    ids.centers.push(center.id, other.id);
    const director = await prisma.user.create({
      data: {
        centerId,
        role: "CENTER_DIRECTOR",
        email: `director-${suffix}@parent-portal.test`,
        passwordHash: "not-a-password",
        displayName: "Director",
        active: true,
      },
      select: { id: true },
    });
    const teacher = await prisma.user.create({
      data: {
        centerId,
        role: "TEACHER",
        email: `teacher-${suffix}@parent-portal.test`,
        passwordHash: "not-a-password",
        displayName: "Teacher",
        active: true,
      },
      select: { id: true },
    });
    directorId = director.id;
    teacherId = teacher.id;
    ids.users.push(director.id, teacher.id);
    async function learner(targetCenter: string, code: string, name: string) {
      return prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { centerId: targetCenter, role: "STUDENT", active: true },
          select: { id: true },
        });
        const profile = await tx.learnerProfile.create({
          data: {
            userId: user.id,
            centerId: targetCenter,
            learnerCode: code,
            displayName: name,
            ageBand: "AGE_9_11",
            pinHash: "not-a-pin",
          },
          select: { id: true },
        });
        ids.users.push(user.id);
        return profile.id;
      });
    }
    learnerId = await learner(centerId, `C1${suffix}`, childName);
    secondLearnerId = await learner(centerId, `C2${suffix}`, "Second child");
    foreignLearnerId = await learner(otherCenterId, `C3${suffix}`, "Foreign child");
  });

  afterAll(async () => {
    if (ids.centers.length === 0) return;
    // The audit log refuses ordinary deletes. This setting lasts only for
    // this transaction, which is how the other integration tests clear fixtures.
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.allow_demo_reset', 'on', true)`;
      await tx.authSession.deleteMany({ where: { user: { centerId: { in: ids.centers } } } });
      await tx.auditLog.deleteMany({ where: { centerId: { in: ids.centers } } });
      await tx.guardianLink.deleteMany({ where: { centerId: { in: ids.centers } } });
      await tx.learnerProfile.deleteMany({ where: { centerId: { in: ids.centers } } });
      await tx.user.deleteMany({ where: { centerId: { in: ids.centers } } });
      await tx.center.deleteMany({ where: { id: { in: ids.centers } } });
    });
  });

  it("lets a director create and link a parent, and records that without the child's name", async () => {
    const director = actor(directorId, "CENTER_DIRECTOR", centerId);
    const suffix = randomUUID().slice(0, 8);
    const created = await createParentAccount(director, `parent-${suffix}@parent-portal.test`, "password12", "password12");
    expect(created).toEqual({ status: "saved", notice: "created" });
    const parent = await prisma.user.findFirst({
      where: { email: `parent-${suffix}@parent-portal.test` },
      select: { id: true, role: true, learnerProfile: { select: { id: true } } },
    });
    expect(parent?.role).toBe("PARENT");
    expect(parent?.learnerProfile).toBeNull();
    parentId = parent?.id ?? "";
    ids.users.push(parentId);
    const linked = await linkGuardianChild(director, parentId, learnerId);
    expect(linked).toEqual({ status: "saved", notice: "linked" });
    const again = await linkGuardianChild(director, parentId, learnerId);
    expect(again).toEqual({ status: "saved", notice: "already" });
    const links = await prisma.guardianLink.findMany({ where: { guardianUserId: parentId, learnerId } });
    expect(links).toHaveLength(1);
    const audit = await prisma.auditLog.findFirst({
      where: { entityType: "GUARDIAN_LINK", entityId: links[0]?.id, action: "CREATE" },
    });
    const text = JSON.stringify(audit?.metadata ?? {});
    expect(text).toContain("guardian-link");
    expect(text).not.toContain(childName);
    expect(text).not.toContain("@");
  });

  it("shows one linked child and hides an unlinked child, another centre, and a guessed link id", async () => {
    const parent = actor(parentId, "PARENT", centerId);
    const children = await listParentChildren(parent);
    expect(children?.map((child) => child.learnerCode.startsWith("C1"))).toEqual([true]);
    expect(children?.[0]?.displayName).toBe(childName);
    const own = children?.[0]?.linkId ?? "";
    const opened = await readParentChild(parent, own);
    expect(opened.kind).toBe("ok");
    if (opened.kind === "ok") expect(opened.learnerCode.startsWith("C1")).toBe(true);
    const views = await prisma.auditLog.count({
      where: { entityType: "GUARDIAN_LINK", entityId: own, action: "VIEW", metadata: { path: ["source"], equals: "guardian-view" } },
    });
    expect(views).toBe(1);
    await readParentChild(parent, own);
    const secondOpening = await prisma.auditLog.count({
      where: { entityType: "GUARDIAN_LINK", entityId: own, action: "VIEW", metadata: { path: ["source"], equals: "guardian-view" } },
    });
    expect(secondOpening).toBe(2);
    const view = await prisma.auditLog.findFirst({ where: { entityType: "GUARDIAN_LINK", entityId: own, action: "VIEW" } });
    expect(JSON.stringify(view?.metadata ?? {})).not.toContain(childName);
    expect((await readParentChild(parent, randomUUID())).kind).toBe("hidden");
    const director = actor(directorId, "CENTER_DIRECTOR", centerId);
    expect(await linkGuardianChild(director, parentId, foreignLearnerId)).toEqual({ status: "hidden" });
    expect(await linkGuardianChild(actor(teacherId, "TEACHER", centerId), parentId, secondLearnerId)).toEqual({ status: "hidden" });
    expect(await createParentAccount(actor(teacherId, "TEACHER", centerId), `no-${randomUUID().slice(0, 8)}@parent-portal.test`, "password12", "password12")).toEqual({ status: "hidden" });
  });

  it("links a second child and a second guardian, then denies a revoked link immediately", async () => {
    const director = actor(directorId, "CENTER_DIRECTOR", centerId);
    expect(await linkGuardianChild(director, parentId, secondLearnerId)).toEqual({ status: "saved", notice: "linked" });
    const suffix = randomUUID().slice(0, 8);
    expect(await createParentAccount(director, `second-${suffix}@parent-portal.test`, "password12", "password12")).toEqual({ status: "saved", notice: "created" });
    const second = await prisma.user.findFirst({ where: { email: `second-${suffix}@parent-portal.test` }, select: { id: true } });
    secondParentId = second?.id ?? "";
    expect(await linkGuardianChild(director, secondParentId, learnerId)).toEqual({ status: "saved", notice: "linked" });
    const firstChildren = await listParentChildren(actor(parentId, "PARENT", centerId));
    const secondChildren = await listParentChildren(actor(secondParentId, "PARENT", centerId));
    expect(firstChildren).toHaveLength(2);
    expect(secondChildren).toHaveLength(1);
    const shared = secondChildren?.[0]?.linkId ?? "";
    expect((await readParentChild(actor(parentId, "PARENT", centerId), shared)).kind).toBe("hidden");
    const ownSecond = firstChildren?.find((child) => child.displayName === "Second child")?.linkId ?? "";
    expect(await revokeGuardianLink(director, ownSecond)).toEqual({ status: "saved", notice: "revoked" });
    const parent = actor(parentId, "PARENT", centerId);
    expect((await listParentChildren(parent))?.some((child) => child.linkId === ownSecond)).toBe(false);
    expect((await readParentChild(parent, ownSecond)).kind).toBe("hidden");
    expect(await linkGuardianChild(director, parentId, secondLearnerId)).toEqual({ status: "saved", notice: "relinked" });
    expect((await listParentChildren(parent))?.some((child) => child.displayName === "Second child")).toBe(true);
    const rows = await prisma.guardianLink.findMany({ where: { guardianUserId: parentId, learnerId: secondLearnerId } });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.revokedAt).toBeNull();
  });

  it("closes a deactivated parent account and revokes the open session", async () => {
    const now = new Date();
    const session = await prisma.authSession.create({
      data: { userId: parentId, lastSeenAt: now, expiresAt: new Date(now.getTime() + 60_000) },
      select: { id: true },
    });
    const director = actor(directorId, "CENTER_DIRECTOR", centerId);
    expect(await setAccountActive(director, parentId, false)).toEqual({ status: "saved" });
    const stored = await prisma.authSession.findUnique({ where: { id: session.id }, select: { revokedAt: true } });
    expect(stored?.revokedAt).not.toBeNull();
    expect(await loadActor(parentId)).toBeNull();
    const stale = actor(parentId, "PARENT", centerId);
    expect(await listParentChildren(stale)).toEqual([]);
    const audit = await prisma.auditLog.findFirst({
      where: { entityType: "USER", entityId: parentId, action: "DEACTIVATE" },
    });
    const text = JSON.stringify(audit?.metadata ?? {});
    expect(text).toContain("false");
    expect(text).not.toContain("@");
    expect(text).not.toContain(childName);
  });
});
