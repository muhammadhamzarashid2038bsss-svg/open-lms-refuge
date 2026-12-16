import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { guardianLinkPlan } from "@/lib/auth/guardian-plan";
import { homeForRole, pageGuard, canOpenParentHome, canManageGuardians, canOpenSpreadsheetTools, canReadLearner, canViewHandoff, canViewProgressNote, canViewRiskSuggestions, type Actor } from "@/lib/auth/permissions";
import { sessionVerdict, shouldDropSessionCookie } from "@/lib/auth/session-policy";
import { readHandoffReport } from "@/lib/data/handoff";
import { listParentChildren } from "@/lib/data/parent-portal";
import { readProgressNote } from "@/lib/data/progress-notes";
import { readLearnerRecord } from "@/lib/data/records";
import { listRiskSuggestions } from "@/lib/data/risk";
import { downloadSubmission, type SubmissionDeps } from "@/lib/data/submissions";
import { createParentAccount, linkGuardianChild } from "@/lib/data/guardians";
import { navigationFor } from "@/lib/navigation";

const CENTER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

function actor(role: Actor["role"], active = true, centerId = CENTER): Actor {
  return {
    id: "33333333-3333-4333-8333-333333333333",
    role,
    centerId,
    active,
    displayName: "Synthetic",
    learnerId: role === "STUDENT" ? "44444444-4444-4444-8444-444444444444" : null,
    assignedSectionIds: [],
    assignedOfferingIds: [],
    enrolledSectionIds: [],
    enrolledOfferingIds: [],
  };
}

describe("parent authentication and denial", () => {
  it("sends a parent to the parent home and keeps other roles on their own homes", () => {
    expect(homeForRole("PARENT")).toBe("/parent");
    expect(pageGuard(actor("PARENT"), "PARENT")).toEqual({ ok: true });
    expect(pageGuard(actor("PARENT"), "TEACHER")).toEqual({ ok: false, redirectTo: "/parent" });
    expect(pageGuard(actor("PARENT"), "CENTER_DIRECTOR")).toEqual({ ok: false, redirectTo: "/parent" });
    expect(pageGuard(actor("PARENT"), "ADMIN")).toEqual({ ok: false, redirectTo: "/parent" });
    expect(pageGuard(actor("PARENT"), "STUDENT")).toEqual({ ok: false, redirectTo: "/parent" });
    expect(pageGuard(actor("TEACHER"), "PARENT")).toEqual({ ok: false, redirectTo: "/teacher" });
    expect(pageGuard(actor("PARENT", false), "PARENT").ok).toBe(true);
    expect(canOpenParentHome(actor("PARENT"))).toBe(true);
    expect(canOpenParentHome(actor("PARENT", false))).toBe(false);
  });

  it("does not put a parent in the staff sidebar", () => {
    const nav = navigationFor("PARENT");
    expect(nav.items).toEqual([]);
    expect(nav.menuLabel).toBeNull();
  });

  it("denies staff tools, private notes, risk suggestions, handoff, and learner records", async () => {
    const parent = actor("PARENT");
    expect(canManageGuardians(parent)).toBe(false);
    expect(canManageGuardians(actor("TEACHER"))).toBe(false);
    expect(await createParentAccount(actor("TEACHER"), "teacher-made@parent-portal.test", "password12", "password12")).toEqual({
      status: "hidden",
    });
    expect(
      await linkGuardianChild(actor("TEACHER"), "77777777-7777-4777-8777-777777777777", "88888888-8888-4888-8888-888888888888"),
    ).toEqual({ status: "hidden" });
    expect(
      await linkGuardianChild(actor("PARENT"), "77777777-7777-4777-8777-777777777777", "88888888-8888-4888-8888-888888888888"),
    ).toEqual({ status: "hidden" });
    expect(canManageGuardians(actor("CENTER_DIRECTOR"))).toBe(true);
    expect(canOpenSpreadsheetTools(parent)).toBe(false);
    expect(canViewRiskSuggestions(parent)).toBe(false);
    expect(canViewProgressNote(parent, { centerId: CENTER, sectionId: "section", offeringId: null })).toBe(false);
    expect(
      canViewHandoff(parent, { centerId: CENTER, sectionId: "section", assignedToId: parent.id, offeringId: "offering" }),
    ).toBe(false);
    expect(canReadLearner(parent, { id: "learner", userId: "user", centerId: CENTER, sectionIds: [] })).toBe(false);
    expect(await readLearnerRecord(parent, "44444444-4444-4444-8444-444444444444")).toBeNull();
    expect(await readProgressNote(parent, "55555555-5555-4555-8555-555555555555")).toBeNull();
    expect(await listRiskSuggestions(parent)).toBeNull();
    expect(await readHandoffReport(parent, "55555555-5555-4555-8555-555555555555", "view")).toBeNull();
    expect(await listParentChildren(actor("TEACHER"))).toBeNull();
  });

  it("does not give a parent a homework file", async () => {
    let opened = false;
    const deps = {
      db: {
        byId: async () => ({
          id: "66666666-6666-4666-8666-666666666666",
          centerId: CENTER,
          sectionId: "section-1",
          offeringSectionId: "section-1",
          offeringActive: true,
          offeringId: "offering-1",
          learnerId: "learner-1",
          submittedById: "student-1",
          uploadState: "STORED",
          storageKey: "private/must-not-open",
        }),
      },
      storage: { get: async () => { opened = true; throw new Error("file opened"); } },
      now: new Date(),
      registerDevice: async () => ({ ok: true, deviceId: "device" }),
    } as unknown as SubmissionDeps;
    const result = await downloadSubmission(actor("PARENT"), "66666666-6666-4666-8666-666666666666", deps);
    expect(result.status).toBe(404);
    expect(opened).toBe(false);
    expect(JSON.stringify(result)).not.toContain("private/must-not-open");
  });

  it("drops a revoked shared-device session", () => {
    const now = new Date("2026-12-16T00:00:00.000Z");
    const verdict = sessionVerdict(
      { revokedAt: now, expiresAt: new Date(now.getTime() + 60_000), lastSeenAt: now },
      now,
    );
    expect(verdict).toBe("revoked");
    expect(shouldDropSessionCookie(verdict)).toBe(true);
    expect(shouldDropSessionCookie("ok")).toBe(false);
  });

  it("plans a same-centre link, a reactivation, and a duplicate without a second row", () => {
    const base = {
      actorActive: true,
      actorRole: "CENTER_DIRECTOR" as const,
      actorCenterId: CENTER,
      parent: { role: "PARENT" as const, centerId: CENTER },
      learnerCenterId: CENTER,
    };
    expect(guardianLinkPlan({ ...base, existing: "missing" })).toBe("create");
    expect(guardianLinkPlan({ ...base, existing: "revoked" })).toBe("reactivate");
    expect(guardianLinkPlan({ ...base, existing: "active" })).toBe("already");
    expect(guardianLinkPlan({ ...base, actorRole: "TEACHER", existing: "missing" })).toBe("hidden");
    expect(guardianLinkPlan({ ...base, actorRole: "PARENT", existing: "missing" })).toBe("hidden");
    expect(guardianLinkPlan({ ...base, learnerCenterId: OTHER, existing: "missing" })).toBe("hidden");
    expect(guardianLinkPlan({ ...base, parent: { role: "PARENT", centerId: OTHER }, existing: "missing" })).toBe("hidden");
    expect(guardianLinkPlan({ ...base, parent: { role: "TEACHER", centerId: CENTER }, existing: "missing" })).toBe("hidden");
    expect(guardianLinkPlan({ ...base, actorActive: false, existing: "missing" })).toBe("hidden");
  });

  it("does not query private models from the parent reader", () => {
    const source = readFileSync(path.join(process.cwd(), "lib/data/parent-portal.ts"), "utf8");
    expect(source).not.toContain("progressNote");
    expect(source).not.toContain("riskFlag");
    expect(source).not.toContain("handoffReport");
    expect(source).not.toContain("transitionProfile");
    expect(source).not.toContain("academicNote");
    expect(source).not.toContain("meetingUrl");
    expect(source).not.toContain("storageKey");
  });
});
