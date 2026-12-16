import { Prisma } from "../../generated/prisma/client";
import { canManageGuardians, type Actor } from "../auth/permissions";
import { guardianLinkPlan } from "../auth/guardian-plan";
import { normalizeEmail } from "../auth/login";
import { hashSecret } from "../auth/password";
import { prisma } from "../db";
import { isUuid } from "../lms/timetable";
import { writeAuditEvent } from "./audit";

export type GuardianResult =
  | { status: "saved"; notice: "created" | "linked" | "relinked" | "already" | "revoked" }
  | { status: "invalid"; message: "password" | "mismatch" | "email" | "used" }
  | { status: "hidden" };

export type GuardianChildRow = {
  linkId: string;
  learnerCode: string;
  displayName: string;
};

export type GuardianParentRow = {
  id: string;
  email: string;
  active: boolean;
  children: GuardianChildRow[];
};

export type GuardianLearnerChoice = {
  id: string;
  learnerCode: string;
  displayName: string;
};

export type GuardianDesk = {
  parents: GuardianParentRow[];
  learners: GuardianLearnerChoice[];
};

function emailOk(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;
}

function cleanDisplayName(raw: string): string | null {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!name || name.includes("@") || name.includes(".")) return null;
  return name;
}

/// The guardian table is added by a migration that is applied by hand.
/// Until that migration is on the database, the director home must still open.
export function guardianStoreMissing(error: unknown): boolean {
  const message = error instanceof Error ? error.message : "";
  return (
    message.includes("guardian_links") ||
    message.includes("invalid input value for enum") ||
    (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2021" || error.code === "P2022"))
  );
}

export async function listGuardianDesk(actor: Actor): Promise<GuardianDesk | null> {
  if (!canManageGuardians(actor)) return null;
  try {
    const [parents, learners] = await Promise.all([
    prisma.user.findMany({
      where: { centerId: actor.centerId, role: "PARENT" },
      orderBy: { email: "asc" },
      select: {
        id: true,
        email: true,
        active: true,
        guardianLinks: {
          where: { revokedAt: null, centerId: actor.centerId },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            learner: { select: { learnerCode: true, displayName: true } },
          },
        },
      },
    }),
    prisma.learnerProfile.findMany({
      where: { centerId: actor.centerId },
      orderBy: { learnerCode: "asc" },
      select: { id: true, learnerCode: true, displayName: true },
    }),
  ]);
  return {
    parents: parents.map((parent) => ({
      id: parent.id,
      email: parent.email ?? "",
      active: parent.active,
      children: parent.guardianLinks.map((link) => ({
        linkId: link.id,
        learnerCode: link.learner.learnerCode,
        displayName: link.learner.displayName,
      })),
    })),
    learners,
  };
  } catch (error) {
    if (guardianStoreMissing(error)) return null;
    throw error;
  }
}

export async function createParentAccount(
  actor: Actor,
  emailRaw: string,
  password: string,
  confirm: string,
  nameRaw = "",
): Promise<GuardianResult> {
  if (!canManageGuardians(actor)) return { status: "hidden" };
  if (password !== confirm) return { status: "invalid", message: "mismatch" };
  if (password.length < 8 || password.length > 200) return { status: "invalid", message: "password" };
  const email = normalizeEmail(emailRaw);
  if (!emailOk(email)) return { status: "invalid", message: "email" };
  const passwordHash = hashSecret(password);
  try {
    await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          centerId: actor.centerId,
          role: "PARENT",
          email,
          passwordHash,
          displayName: cleanDisplayName(nameRaw),
          active: true,
        },
        select: { id: true },
      });
      await writeAuditEvent(tx, {
        actor,
        action: "CREATE",
        entityType: "USER",
        entityId: created.id,
        metadata: { source: "guardian-account", active: true },
      });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { status: "invalid", message: "used" };
    }
    return { status: "hidden" };
  }
  return { status: "saved", notice: "created" };
}

export async function linkGuardianChild(actor: Actor, parentId: string, learnerId: string): Promise<GuardianResult> {
  if (!canManageGuardians(actor) || !isUuid(parentId) || !isUuid(learnerId)) return { status: "hidden" };
  try {
    return await prisma.$transaction(async (tx) => {
      const parent = await tx.user.findFirst({
        where: { id: parentId, centerId: actor.centerId },
        select: { id: true, role: true, centerId: true },
      });
      const learner = await tx.learnerProfile.findFirst({
        where: { id: learnerId },
        select: { id: true, centerId: true },
      });
      const existing = parent
        ? await tx.guardianLink.findUnique({
            where: { guardianUserId_learnerId: { guardianUserId: parent.id, learnerId } },
            select: { id: true, revokedAt: true, centerId: true },
          })
        : null;
      const plan = guardianLinkPlan({
        actorActive: actor.active,
        actorRole: actor.role,
        actorCenterId: actor.centerId,
        parent: parent ? { role: parent.role, centerId: parent.centerId } : null,
        learnerCenterId: learner?.centerId ?? null,
        existing: !existing ? "missing" : existing.revokedAt ? "revoked" : "active",
      });
      if (plan === "hidden" || !parent || !learner) return { status: "hidden" };
      if (plan === "already") return { status: "saved", notice: "already" };
      if (plan === "reactivate" && existing) {
        if (existing.centerId !== actor.centerId) return { status: "hidden" };
        await tx.guardianLink.update({
          where: { id: existing.id },
          data: { revokedAt: null },
        });
        await writeAuditEvent(tx, {
          actor,
          action: "UPDATE",
          entityType: "GUARDIAN_LINK",
          entityId: existing.id,
          metadata: { source: "guardian-reactivate" },
        });
        return { status: "saved", notice: "relinked" };
      }
      const created = await tx.guardianLink.create({
        data: {
          guardianUserId: parent.id,
          learnerId: learner.id,
          centerId: actor.centerId,
          createdById: actor.id,
        },
        select: { id: true },
      });
      await writeAuditEvent(tx, {
        actor,
        action: "CREATE",
        entityType: "GUARDIAN_LINK",
        entityId: created.id,
        metadata: { source: "guardian-link" },
      });
      return { status: "saved", notice: "linked" };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { status: "saved", notice: "already" };
    }
    return { status: "hidden" };
  }
}

export async function revokeGuardianLink(actor: Actor, linkId: string): Promise<GuardianResult> {
  if (!canManageGuardians(actor) || !isUuid(linkId)) return { status: "hidden" };
  const now = new Date();
  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.guardianLink.updateMany({
        where: { id: linkId, centerId: actor.centerId, revokedAt: null },
        data: { revokedAt: now },
      });
      if (updated.count !== 1) return { status: "hidden" };
      await writeAuditEvent(tx, {
        actor,
        action: "DEACTIVATE",
        entityType: "GUARDIAN_LINK",
        entityId: linkId,
        metadata: { source: "guardian-revoke" },
      });
      return { status: "saved", notice: "revoked" };
    });
  } catch {
    return { status: "hidden" };
  }
}
