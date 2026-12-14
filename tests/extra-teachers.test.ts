import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  EXTRA_CENTER_CODE,
  EXTRA_LEARNER_PIN,
  EXTRA_TEACHER_PASSWORD,
  EXTRA_TEACHERS,
} from "../prisma/extra-teachers";

describe("extra demo teachers", () => {
  it("follows the original three-teacher pattern without reusing their identities", () => {
    const seed = readFileSync(join(process.cwd(), "prisma/seed.ts"), "utf8");
    expect(seed).toContain('const DEMO_PASSWORD = "demo-password"');
    expect(seed).toContain('const DEMO_PIN = "1234"');
    expect(EXTRA_TEACHER_PASSWORD).toBe("demo-password");
    expect(EXTRA_LEARNER_PIN).toBe("1234");
    expect(EXTRA_CENTER_CODE).toBe("DEMO");
    expect(EXTRA_TEACHERS).toHaveLength(6);
    expect(EXTRA_TEACHERS.map((teacher) => teacher.email)).toEqual([
      "teacher.four@demo.invalid",
      "teacher.five@demo.invalid",
      "teacher.six@demo.invalid",
      "teacher.seven@demo.invalid",
      "teacher.eight@demo.invalid",
      "teacher.nine@demo.invalid",
    ]);
    for (const email of ["teacher.one@demo.invalid", "teacher.two@demo.invalid", "teacher.three@demo.invalid"]) {
      expect(seed).toContain(email);
      expect(EXTRA_TEACHERS.some((teacher) => teacher.email === email)).toBe(false);
    }
  });

  it("gives each teacher a private class and three learners", () => {
    const ids = new Set<string>();
    const learnerCodes = new Set<string>();
    const courseCodes = new Set<string>();
    for (const teacher of EXTRA_TEACHERS) {
      expect(teacher.learners).toHaveLength(3);
      courseCodes.add(teacher.courseCode);
      for (const id of [
        teacher.userId,
        teacher.courseId,
        teacher.sectionId,
        teacher.sectionTeacherId,
        teacher.offeringId,
        teacher.auditId,
      ]) {
        expect(ids.has(id)).toBe(false);
        ids.add(id);
        expect(id.startsWith("00000000-0000-4000-8001-")).toBe(true);
      }
      for (const learner of teacher.learners) {
        expect(learnerCodes.has(learner.learnerCode)).toBe(false);
        learnerCodes.add(learner.learnerCode);
        const codeNumber = Number(learner.learnerCode.slice(4));
        expect(codeNumber).toBeGreaterThan(30);
        for (const id of [learner.userId, learner.profileId, learner.enrollmentId]) {
          expect(ids.has(id)).toBe(false);
          ids.add(id);
        }
      }
    }
    expect(courseCodes.size).toBe(6);
    expect(learnerCodes.size).toBe(18);
  });

  it("is added by a script that does not edit or remove existing rows", () => {
    const script = readFileSync(join(process.cwd(), "prisma/seed-extra-teachers.ts"), "utf8");
    expect(script).toContain("EXTRA_TEACHERS");
    expect(script).not.toContain("deleteMany");
    expect(script).not.toContain("updateMany");
    expect(script).not.toContain(".delete(");
    expect(script).not.toContain(".update(");
    expect(script).not.toContain(".upsert(");
    expect(script).not.toContain("wipeDemo");
    expect(script).not.toContain("allow_demo_reset");
    expect(script).not.toContain("$executeRaw");
    expect(script).not.toContain("$queryRaw");
  });
});