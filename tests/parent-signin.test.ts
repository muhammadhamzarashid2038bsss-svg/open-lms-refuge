import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hashSecret } from "@/lib/auth/password";
import { authenticateStaff, parentDoorAllows, staffDoorAllows } from "@/lib/auth/login";
import type { StaffCredential } from "@/lib/auth/lookup";
import type { ThrottleRow, ThrottleStore } from "@/lib/auth/throttle";

function memoryStore(): ThrottleStore {
  const rows = new Map<string, ThrottleRow>();
  return {
    async get(key) {
      return rows.get(key) ?? null;
    },
    async save(key, row) {
      rows.set(key, { ...row });
    },
    async clear(key) {
      rows.delete(key);
    },
  };
}

const password = "family-pass-12";

function account(role: StaffCredential["role"], active: boolean): StaffCredential {
  return {
    id: `${role}-1`,
    centerId: "center-a",
    role,
    active,
    passwordHash: hashSecret(password),
  };
}

describe("parent and staff sign-in doors", () => {
  const parent = account("PARENT", true);
  const inactive = account("PARENT", false);
  const teacher = account("TEACHER", true);
  const now = new Date("2026-12-16T00:00:00.000Z");

  function signIn(email: string, attempt: string, findStaff: (value: string) => Promise<StaffCredential | null>) {
    return authenticateStaff({
      email,
      password: attempt,
      now,
      ip: "203.0.113.20",
      store: memoryStore(),
      findStaff,
    });
  }

  it("accepts an active parent and rejects an inactive parent with the same password", async () => {
    const parentFinder = async (email: string) => {
      if (email === "parent@example.test") return parent;
      if (email === "inactive@example.test") return inactive;
      return null;
    };
    const success = await signIn("parent@example.test", password, parentFinder);
    const switchedOff = await signIn("inactive@example.test", password, parentFinder);
    expect(success).toMatchObject({ ok: true, role: "PARENT" });
    expect(switchedOff).toEqual({ ok: false, error: "deactivated" });
    if (success.ok) expect(parentDoorAllows(success.role)).toBe(true);
  });

  it("rejects a teacher on the parent door and a parent on the staff door", async () => {
    const parentFinder = async (email: string) => (email === "parent@example.test" ? parent : null);
    const staffFinder = async (email: string) => (email === "teacher@example.test" ? teacher : null);
    const teacherAtParentDoor = await signIn("teacher@example.test", password, parentFinder);
    const parentAtStaffDoor = await signIn("parent@example.test", password, staffFinder);
    const learnerAtParentDoor = await signIn("learner@example.test", password, parentFinder);
    expect(teacherAtParentDoor).toEqual({ ok: false, error: "mismatch" });
    expect(parentAtStaffDoor).toEqual({ ok: false, error: "mismatch" });
    expect(learnerAtParentDoor).toEqual({ ok: false, error: "mismatch" });
    expect(staffDoorAllows("PARENT")).toBe(false);
    expect(parentDoorAllows("TEACHER")).toBe(false);
    expect(staffDoorAllows("TEACHER")).toBe(true);
  });

  it("sends a parent to the family home and leaves staff and learners on the opening page", () => {
    const source = readFileSync(path.join(process.cwd(), "app/actions/auth.ts"), "utf8");
    const parentAction = source.slice(source.indexOf("export async function signInParent"), source.indexOf("export async function signInLearner"));
    const staffAction = source.slice(source.indexOf("export async function signInStaff"), source.indexOf("export async function signInParent"));
    const learnerAction = source.slice(source.indexOf("export async function signInLearner"), source.indexOf("export async function logout"));
    expect(parentAction).toContain('redirect("/parent")');
    expect(parentAction).toContain("findParentByEmail");
    expect(parentAction).not.toContain('redirect("/opening")');
    expect(staffAction).toContain('redirect("/opening")');
    expect(staffAction).toContain("findStaffByEmail");
    expect(staffAction).toContain("staffDoorAllows");
    expect(learnerAction).toContain('redirect("/opening")');
    expect(learnerAction).toContain("findLearnerByCode");
  });
});
