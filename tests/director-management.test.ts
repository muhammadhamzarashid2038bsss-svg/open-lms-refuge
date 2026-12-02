import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadActor } from "../lib/auth/load-actor";
import { canEditAssignedRecords, canViewProgressNote } from "../lib/auth/permissions";
import { OFFERING_INACTIVE } from "../lib/auth/offering-access";
import { createCourse, updateCourse } from "../lib/data/courses";
import { createLearnerGroup, enrolLearner } from "../lib/data/learner-groups";
import {
  assignOfferingTeacher,
  createOffering,
  endOfferingTeacher,
  setOfferingActive,
} from "../lib/data/offerings";
import { readProgressNote } from "../lib/data/progress-notes";
import { createTimetableSession } from "../lib/data/timetable";
import { prisma } from "../lib/db";
import { assertConnectedTestDatabase } from "../lib/test-db/connect";

const now = new Date("2026-06-15T12:00:00.000Z");

describe("director and administrator offering management", () => {
  const ids = {
    centerA: "",
    centerB: "",
    director: "",
    otherDirector: "",
    admin: "",
    teacher: "",
    teacherTwo: "",
    learnerId: "",
    courseA: "",
    courseB: "",
    groupA: "",
    groupB: "",
    offering: "",
    noteId: "",
  };

  async function removeCenter(centerId: string) {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.allow_demo_reset', 'on', true)`;
      await tx.auditLog.deleteMany({ where: { centerId } });
      await tx.progressNoteVersion.deleteMany({ where: { progressNote: { section: { centerId } } } });
    });
    await prisma.progressNote.deleteMany({ where: { section: { centerId } } });
    await prisma.classSession.deleteMany({ where: { section: { centerId } } });
    await prisma.offeringTeacher.deleteMany({ where: { offering: { section: { centerId } } } });
    await prisma.sectionTeacher.deleteMany({ where: { section: { centerId } } });
    await prisma.enrollment.deleteMany({ where: { section: { centerId } } });
    await prisma.section.deleteMany({ where: { centerId } });
    await prisma.course.deleteMany({ where: { centerId } });
    await prisma.device.deleteMany({ where: { centerId } });
    await prisma.$transaction(async (tx) => {
      await tx.learnerProfile.deleteMany({ where: { centerId } });
      await tx.user.deleteMany({ where: { centerId } });
    });
    await prisma.center.deleteMany({ where: { id: centerId } });
  }

  beforeAll(async () => {
    await assertConnectedTestDatabase();
    const suffix = crypto.randomUUID().slice(0, 8);
    const centerA = await prisma.center.create({
      data: { name: "Manage test", code: `MA${suffix}`, timezone: "UTC" },
      select: { id: true },
    });
    const centerB = await prisma.center.create({
      data: { name: "Manage other", code: `MB${suffix}`, timezone: "UTC" },
      select: { id: true },
    });
    ids.centerA = centerA.id;
    ids.centerB = centerB.id;

    async function person(centerId: string, role: "TEACHER" | "CENTER_DIRECTOR" | "ADMIN", email: string) {
      const user = await prisma.user.create({
        data: {
          centerId,
          role,
          email,
          passwordHash: "manage-test-not-a-password",
          displayName: email,
          active: true,
        },
        select: { id: true },
      });
      return user.id;
    }

    ids.director = await person(centerA.id, "CENTER_DIRECTOR", `director-${suffix}@manage.test`);
    ids.otherDirector = await person(centerB.id, "CENTER_DIRECTOR", `other-${suffix}@manage.test`);
    ids.admin = await person(centerA.id, "ADMIN", `admin-${suffix}@manage.test`);
    ids.teacher = await person(centerA.id, "TEACHER", `teacher-${suffix}@manage.test`);
    ids.teacherTwo = await person(centerA.id, "TEACHER", `teacher-two-${suffix}@manage.test`);
    const learner = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { centerId: centerA.id, role: "STUDENT", active: true },
        select: { id: true },
      });
      return tx.learnerProfile.create({
        data: {
          userId: user.id,
          centerId: centerA.id,
          learnerCode: `ML${suffix}`,
          displayName: "Manage learner",
          ageBand: "AGE_12_14",
          pinHash: "manage-test-not-a-pin",
        },
        select: { id: true },
      });
    });
    ids.learnerId = learner.id;
  });

  afterAll(async () => {
    await assertConnectedTestDatabase();
    const centers = await prisma.center.findMany({
      where: { name: { in: ["Manage test", "Manage other"] } },
      select: { id: true },
    });
    for (const center of centers) await removeCenter(center.id);
    await prisma.$disconnect();
  });

  async function actor(userId: string) {
    const loaded = await loadActor(userId, now);
    if (!loaded) throw new Error("missing actor");
    return loaded;
  }

  it("lets a director create a course only in their own centre", async () => {
    const director = await actor(ids.director);
    const created = await createCourse(director, {
      title: "Centre English",
      code: "ENG-M1",
      academicYear: 2026,
      semester: "SEMESTER_1",
    });
    expect(created.ok).toBe(true);
    if (created.ok) ids.courseA = created.courseId;
    const blocked = await createCourse(director, {
      title: "Other English",
      code: "ENG-X1",
      academicYear: 2026,
      semester: "SEMESTER_1",
      centerId: ids.centerB,
    });
    expect(blocked.ok).toBe(false);
    const edited = await updateCourse(director, ids.courseA, {
      title: "Centre English revised",
      code: "ENG-M1",
      academicYear: 2026,
      semester: "SEMESTER_1",
    });
    expect(edited.ok).toBe(true);
  });

  it("lets an administrator manage courses in a centre they administer, and blocks a teacher", async () => {
    const admin = await actor(ids.admin);
    const created = await createCourse(admin, {
      title: "Other centre maths",
      code: "NUM-B1",
      academicYear: 2026,
      semester: "SEMESTER_1",
      centerId: ids.centerB,
    });
    expect(created.ok).toBe(true);
    if (created.ok) ids.courseB = created.courseId;
    const teacher = await actor(ids.teacher);
    const teacherCourse = await createCourse(teacher, {
      title: "Teacher course",
      code: "TCH-1",
      academicYear: 2026,
      semester: "SEMESTER_1",
    });
    expect(teacherCourse.ok).toBe(false);
    const teacherEdit = await updateCourse(teacher, ids.courseA, {
      title: "Teacher rewrite",
      code: "ENG-M1",
      academicYear: 2026,
      semester: "SEMESTER_1",
    });
    expect(teacherEdit.ok).toBe(false);
  });

  it("creates a learner group without a course and keeps it inside the centre", async () => {
    const director = await actor(ids.director);
    const created = await createLearnerGroup(director, { name: "Morning Group" });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    ids.groupA = created.sectionId;
    const row = await prisma.section.findUnique({
      where: { id: created.sectionId },
      select: { courseId: true, centerId: true, offerings: { select: { id: true } } },
    });
    expect(row?.courseId).toBeNull();
    expect(row?.centerId).toBe(ids.centerA);
    expect(row?.offerings).toEqual([]);
    const other = await createLearnerGroup(director, { name: "Elsewhere", centerId: ids.centerB });
    expect(other.ok).toBe(false);
    const otherDirector = await actor(ids.otherDirector);
    const groupB = await createLearnerGroup(otherDirector, { name: "Afternoon Group" });
    expect(groupB.ok).toBe(true);
    if (groupB.ok) ids.groupB = groupB.sectionId;
  });

  it("links one course to one group and refuses a mismatch or a duplicate", async () => {
    const director = await actor(ids.director);
    const created = await createOffering(director, { courseId: ids.courseA, sectionId: ids.groupA });
    expect(created.ok).toBe(true);
    if (created.ok) ids.offering = created.offeringId;
    const duplicate = await createOffering(director, { courseId: ids.courseA, sectionId: ids.groupA });
    expect(duplicate.ok).toBe(false);
    const mismatch = await createOffering(director, { courseId: ids.courseA, sectionId: ids.groupB });
    expect(mismatch.ok).toBe(false);
    const admin = await actor(ids.admin);
    const adminMismatch = await createOffering(admin, { courseId: ids.courseB, sectionId: ids.groupA });
    expect(adminMismatch.ok).toBe(false);
    if (!adminMismatch.ok) expect(adminMismatch.message).toContain("same centre");
  });

  it("assigns more than one teacher, keeps history, and refuses a second open row", async () => {
    const director = await actor(ids.director);
    const teacher = await actor(ids.teacher);
    const self = await assignOfferingTeacher(teacher, {
      offeringId: ids.offering,
      teacherId: ids.teacher,
      startsOn: "2026-06-01",
    });
    expect(self.ok).toBe(false);
    const first = await assignOfferingTeacher(director, {
      offeringId: ids.offering,
      teacherId: ids.teacher,
      startsOn: "2026-06-01",
    });
    const second = await assignOfferingTeacher(director, {
      offeringId: ids.offering,
      teacherId: ids.teacherTwo,
      startsOn: "2026-06-01",
    });
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    const again = await assignOfferingTeacher(director, {
      offeringId: ids.offering,
      teacherId: ids.teacher,
      startsOn: "2026-06-08",
    });
    expect(again.ok).toBe(false);
    const open = await prisma.offeringTeacher.findFirst({
      where: { offeringId: ids.offering, teacherId: ids.teacher, endsOn: null },
      select: { id: true },
    });
    if (!open) throw new Error("missing open assignment");
    const ended = await endOfferingTeacher(director, { assignmentId: open.id, endsOn: "2026-06-10" });
    expect(ended.ok).toBe(true);
    const rows = await prisma.offeringTeacher.findMany({
      where: { offeringId: ids.offering, teacherId: ids.teacher },
      select: { endsOn: true },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.endsOn).not.toBeNull();
    const stillOpen = await prisma.offeringTeacher.count({
      where: { offeringId: ids.offering, teacherId: ids.teacherTwo, endsOn: null },
    });
    expect(stillOpen).toBe(1);
  });

  it("retires an offering without deleting its meeting and blocks new teaching work", async () => {
    const director = await actor(ids.director);
    const session = await createTimetableSession(director, ids.groupA, {
      title: "Morning English",
      weekday: "MONDAY",
      startTime: "09:00",
      endTime: "10:00",
      weekOf: "2026-06-15",
      deliveryMode: "IN_PERSON",
    });
    expect(session.ok).toBe(true);
    const before = await prisma.classSession.count({ where: { offeringId: ids.offering } });
    expect(before).toBe(1);
    const retired = await setOfferingActive(director, ids.offering, false);
    expect(retired.ok).toBe(true);
    const after = await prisma.classSession.count({ where: { offeringId: ids.offering } });
    expect(after).toBe(before);
    const stored = await prisma.courseOffering.findUnique({ where: { id: ids.offering }, select: { active: true } });
    expect(stored?.active).toBe(false);
    const assignment = await assignOfferingTeacher(director, {
      offeringId: ids.offering,
      teacherId: ids.teacher,
      startsOn: "2026-06-20",
    });
    expect(assignment.ok).toBe(false);
    const nextClass = await createTimetableSession(director, ids.groupA, {
      title: "After retirement",
      weekday: "TUESDAY",
      startTime: "09:00",
      endTime: "10:00",
      weekOf: "2026-06-15",
      deliveryMode: "IN_PERSON",
    });
    expect(nextClass.ok).toBe(false);
    if (!nextClass.ok) expect(nextClass.message).toBe(OFFERING_INACTIVE);
  });

  it("keeps administrator grade and private-note restrictions", async () => {
    const director = await actor(ids.director);
    const enrolled = await enrolLearner(director, ids.groupA, ids.learnerId);
    expect(enrolled).toEqual({ ok: true });
    const deviceId = crypto.randomUUID();
    await prisma.device.create({
      data: { id: deviceId, centerId: ids.centerA, label: "Manage phone", registeredById: ids.teacher },
    });
    const note = await prisma.progressNote.create({
      data: {
        learnerId: ids.learnerId,
        sectionId: ids.groupA,
        offeringId: ids.offering,
        authorId: ids.teacher,
        body: "Private manage note",
        skillGaps: [],
        deviceId,
        versionVector: { [deviceId]: 1 },
        deviceRecordedAt: now,
        syncedAt: now,
        createdOffline: false,
      },
      select: { id: true },
    });
    ids.noteId = note.id;
    const admin = await actor(ids.admin);
    expect(canEditAssignedRecords(admin, { id: ids.groupA, centerId: ids.centerA }, ids.offering)).toBe(false);
    expect(
      canViewProgressNote(admin, { centerId: ids.centerA, sectionId: ids.groupA, offeringId: ids.offering }),
    ).toBe(false);
    const viewed = await readProgressNote(admin, note.id);
    expect(viewed).toBeNull();
  });
});
