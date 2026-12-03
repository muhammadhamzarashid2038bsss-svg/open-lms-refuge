import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadActor } from "../lib/auth/load-actor";
import { assignOfferingTeacher, createOffering, endOfferingTeacher, setOfferingActive } from "../lib/data/offerings";
import { TEACHER_ASSIGNMENT_OVERLAP } from "../lib/data/timetable";
import { createTimetableSession, updateTimetableSession } from "../lib/data/timetable";
import { prisma } from "../lib/db";
import type { TimetableInput } from "../lib/lms/timetable";
import { assertConnectedTestDatabase } from "../lib/test-db/connect";

const now = new Date("2027-06-07T08:00:00.000Z");
const weekOf = "2027-06-07";
const early = new Date("2020-01-01T00:00:00.000Z");

describe("timetable conflicts follow the subject, the group, and the teacher", () => {
  const ids = {
    center: "",
    director: "",
    teacherA: "",
    teacherB: "",
    courseA: "",
    courseB: "",
    sectionA: "",
    sectionB: "",
    offeringA: "",
    offeringA2: "",
    offeringB: "",
    offeringOther: "",
  };

  async function removeCenter(centerId: string) {
    await prisma.classSession.deleteMany({ where: { section: { centerId } } });
    await prisma.offeringTeacher.deleteMany({ where: { offering: { section: { centerId } } } });
    await prisma.courseOffering.deleteMany({ where: { section: { centerId } } });
    await prisma.section.deleteMany({ where: { centerId } });
    await prisma.course.deleteMany({ where: { centerId } });
    await prisma.user.deleteMany({ where: { centerId } });
    await prisma.center.deleteMany({ where: { id: centerId } });
  }

  beforeAll(async () => {
    await assertConnectedTestDatabase();
    const leftover = await prisma.center.findMany({ where: { name: "Timetable conflict centre" }, select: { id: true } });
    for (const center of leftover) await removeCenter(center.id);
    const suffix = crypto.randomUUID().slice(0, 8);
    const center = await prisma.center.create({
      data: { name: "Timetable conflict centre", code: `TC${suffix}`, timezone: "UTC" },
      select: { id: true },
    });
    ids.center = center.id;
    async function user(role: "CENTER_DIRECTOR" | "TEACHER", name: string) {
      const row = await prisma.user.create({
        data: {
          centerId: center.id,
          role,
          email: `${name}-${suffix}@timetable-conflict.test`,
          passwordHash: "timetable-conflict-not-a-password",
          displayName: name,
          active: true,
        },
        select: { id: true },
      });
      return row.id;
    }
    ids.director = await user("CENTER_DIRECTOR", "director");
    ids.teacherA = await user("TEACHER", "teacher-a");
    ids.teacherB = await user("TEACHER", "teacher-b");
    async function course(title: string, code: string) {
      const row = await prisma.course.create({
        data: { centerId: center.id, title, code, academicYear: 2027, semester: "SEMESTER_1" },
        select: { id: true },
      });
      return row.id;
    }
    ids.courseA = await course("Literacy", `LI${suffix.slice(0, 4)}`);
    ids.courseB = await course("Numeracy", `NU${suffix.slice(0, 4)}`);
    async function group(name: string) {
      const row = await prisma.section.create({
        data: { centerId: center.id, name, courseId: null },
        select: { id: true },
      });
      return row.id;
    }
    ids.sectionA = await group("Group A");
    ids.sectionB = await group("Group B");
    async function offering(sectionId: string, courseId: string) {
      const row = await prisma.courseOffering.create({
        data: { sectionId, courseId, active: true },
        select: { id: true },
      });
      return row.id;
    }
    ids.offeringA = await offering(ids.sectionA, ids.courseA);
    ids.offeringA2 = await offering(ids.sectionA, ids.courseB);
    ids.offeringB = await offering(ids.sectionB, ids.courseA);
    ids.offeringOther = await offering(ids.sectionB, ids.courseB);
    await prisma.offeringTeacher.createMany({
      data: [
        { offeringId: ids.offeringA, teacherId: ids.teacherA, startsOn: early },
        { offeringId: ids.offeringA2, teacherId: ids.teacherA, startsOn: early },
        { offeringId: ids.offeringB, teacherId: ids.teacherA, startsOn: early },
        { offeringId: ids.offeringOther, teacherId: ids.teacherB, startsOn: early },
      ],
    });
  });

  afterAll(async () => {
    await assertConnectedTestDatabase();
    if (ids.center) await removeCenter(ids.center);
    await prisma.$disconnect();
  });

  async function director() {
    const actor = await loadActor(ids.director, now);
    if (!actor) throw new Error("missing director");
    return actor;
  }

  function input(title: string, startTime: string, endTime: string, week = weekOf): TimetableInput {
    return {
      title,
      weekday: "MONDAY",
      startTime,
      endTime,
      weekOf: week,
      deliveryMode: "IN_PERSON",
      meetingUrl: null,
      linkedResourceId: null,
    };
  }

  async function book(sectionId: string, offeringId: string, title: string, startTime: string, endTime: string, week = weekOf) {
    return createTimetableSession(await director(), sectionId, input(title, startTime, endTime, week), prisma, offeringId);
  }

  async function clearClasses() {
    await prisma.classSession.deleteMany({ where: { section: { centerId: ids.center } } });
  }

  it("refuses two classes of one subject at the same time", async () => {
    await clearClasses();
    expect((await book(ids.sectionA, ids.offeringA, "Literacy first", "09:00", "10:00")).ok).toBe(true);
    const again = await book(ids.sectionA, ids.offeringA, "Literacy clash", "09:30", "10:15");
    expect(again).toMatchObject({ ok: false, message: "This time overlaps another class in this section. Pick a different time." });
  });

  it("refuses two subjects in one group at the same time", async () => {
    await clearClasses();
    expect((await book(ids.sectionA, ids.offeringA, "Literacy hour", "09:00", "10:00")).ok).toBe(true);
    const numeracy = await book(ids.sectionA, ids.offeringA2, "Numeracy hour", "09:00", "10:00");
    expect(numeracy).toMatchObject({ ok: false, message: "This time overlaps another class in this section. Pick a different time." });
  });

  it("refuses the same teacher in two groups at the same time, including a different course", async () => {
    await clearClasses();
    expect((await book(ids.sectionA, ids.offeringA, "Group A literacy", "09:00", "10:00")).ok).toBe(true);
    const sameCourse = await book(ids.sectionB, ids.offeringB, "Group B literacy", "09:00", "10:00");
    expect(sameCourse).toMatchObject({
      ok: false,
      message: "This time overlaps another class for a teacher of this subject. Pick a different time.",
    });
    const extra = await prisma.offeringTeacher.create({
      data: { offeringId: ids.offeringOther, teacherId: ids.teacherA, startsOn: early },
      select: { id: true },
    });
    try {
      const otherCourse = await book(ids.sectionB, ids.offeringOther, "Group B numeracy", "09:00", "10:00");
      expect(otherCourse).toMatchObject({
        ok: false,
        message: "This time overlaps another class for a teacher of this subject. Pick a different time.",
      });
    } finally {
      await prisma.offeringTeacher.delete({ where: { id: extra.id } });
    }
    expect((await book(ids.sectionB, ids.offeringOther, "Other teacher numeracy", "09:00", "10:00")).ok).toBe(true);
  });

  it("allows the same teacher at different times and another teacher at the same time", async () => {
    await clearClasses();
    expect((await book(ids.sectionA, ids.offeringA, "Morning literacy", "09:00", "10:00")).ok).toBe(true);
    expect((await book(ids.sectionB, ids.offeringB, "Later literacy", "10:00", "11:00")).ok).toBe(true);
    expect((await book(ids.sectionB, ids.offeringOther, "Other teacher same clock", "09:00", "10:00")).ok).toBe(true);
  });

  it("checks every teacher assigned to the subject", async () => {
    await clearClasses();
    const second = await prisma.offeringTeacher.create({
      data: { offeringId: ids.offeringA, teacherId: ids.teacherB, startsOn: early },
      select: { id: true },
    });
    try {
      expect((await book(ids.sectionB, ids.offeringOther, "Teacher B numeracy", "09:00", "10:00")).ok).toBe(true);
      const blocked = await book(ids.sectionA, ids.offeringA, "Both teachers", "09:00", "10:00");
      expect(blocked.ok).toBe(false);
    } finally {
      await prisma.offeringTeacher.delete({ where: { id: second.id } });
    }
  });

  it("ignores an assignment that has not started or has already ended", async () => {
    await clearClasses();
    const future = await prisma.offeringTeacher.create({
      data: { offeringId: ids.offeringOther, teacherId: ids.teacherA, startsOn: new Date("2028-01-01T00:00:00.000Z") },
      select: { id: true },
    });
    const ended = await prisma.offeringTeacher.create({
      data: {
        offeringId: ids.offeringA2,
        teacherId: ids.teacherB,
        startsOn: new Date("2020-01-01T00:00:00.000Z"),
        endsOn: new Date("2026-12-31T00:00:00.000Z"),
      },
      select: { id: true },
    });
    try {
      expect((await book(ids.sectionB, ids.offeringOther, "Future assignment class", "13:00", "14:00")).ok).toBe(true);
      expect((await book(ids.sectionA, ids.offeringA, "Teacher A same afternoon", "13:00", "14:00")).ok).toBe(true);
      expect((await book(ids.sectionA, ids.offeringA2, "Ended assignment class", "15:00", "16:00")).ok).toBe(true);
      expect((await book(ids.sectionB, ids.offeringOther, "Teacher B same late hour", "15:00", "16:00")).ok).toBe(true);
    } finally {
      await prisma.offeringTeacher.deleteMany({ where: { id: { in: [future.id, ended.id] } } });
    }
  });

  it("lets a new class replace a cancelled one and keeps a held class as a conflict", async () => {
    await clearClasses();
    const first = await book(ids.sectionA, ids.offeringA, "To cancel", "09:00", "10:00");
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const cancelled = await updateTimetableSession(await director(), ids.sectionA, first.sessionId, {
      ...input("To cancel", "09:00", "10:00"),
      status: "CANCELLED",
    });
    expect(cancelled.ok).toBe(true);
    const kept = await prisma.classSession.findUniqueOrThrow({ where: { id: first.sessionId }, select: { status: true } });
    expect(kept.status).toBe("CANCELLED");
    expect((await book(ids.sectionA, ids.offeringA, "Replacement", "09:00", "10:00")).ok).toBe(true);

    await prisma.classSession.create({
      data: {
        sectionId: ids.sectionB,
        offeringId: ids.offeringB,
        title: "Already held",
        startsAt: new Date("2027-06-07T11:00:00.000Z"),
        endsAt: new Date("2027-06-07T12:00:00.000Z"),
        deliveryMode: "IN_PERSON",
        status: "HELD",
      },
    });
    const held = await book(ids.sectionA, ids.offeringA, "Against a held class", "11:00", "12:00");
    expect(held.ok).toBe(false);
  });

  it("refuses an edit that would double-book the group or the teacher", async () => {
    await clearClasses();
    const kept = await book(ids.sectionA, ids.offeringA, "Stays", "09:00", "10:00");
    const movable = await book(ids.sectionA, ids.offeringA2, "Moves", "14:00", "15:00");
    const elsewhere = await book(ids.sectionB, ids.offeringB, "Other group", "16:00", "17:00");
    expect(kept.ok && movable.ok && elsewhere.ok).toBe(true);
    if (!kept.ok || !movable.ok || !elsewhere.ok) return;
    const ontoGroup = await updateTimetableSession(await director(), ids.sectionA, movable.sessionId, input("Moves", "09:30", "10:30"));
    expect(ontoGroup.ok).toBe(false);
    const ontoTeacher = await updateTimetableSession(await director(), ids.sectionB, elsewhere.sessionId, input("Other group", "09:00", "10:00"));
    expect(ontoTeacher.ok).toBe(false);
    const stored = await prisma.classSession.findUniqueOrThrow({ where: { id: movable.sessionId }, select: { startsAt: true } });
    expect(stored.startsAt.toISOString()).toBe("2027-06-07T14:00:00.000Z");
  });

  it("refuses a new assignment that would double-book the teacher and keeps an ended row", async () => {
    await clearClasses();
    expect((await book(ids.sectionA, ids.offeringA, "Literacy standing", "09:00", "10:00")).ok).toBe(true);
    expect((await book(ids.sectionB, ids.offeringOther, "Numeracy standing", "09:00", "10:00")).ok).toBe(true);
    const actor = await director();
    const refused = await assignOfferingTeacher(actor, {
      offeringId: ids.offeringOther,
      teacherId: ids.teacherA,
      startsOn: "2020-01-01",
    });
    expect(refused).toEqual({ ok: false, message: TEACHER_ASSIGNMENT_OVERLAP });
    const later = await assignOfferingTeacher(actor, {
      offeringId: ids.offeringOther,
      teacherId: ids.teacherA,
      startsOn: "2028-01-01",
    });
    expect(later.ok).toBe(true);
    const created = await prisma.offeringTeacher.findFirstOrThrow({
      where: { offeringId: ids.offeringOther, teacherId: ids.teacherA, startsOn: new Date("2028-01-01T00:00:00.000Z") },
      select: { id: true },
    });
    const ended = await endOfferingTeacher(actor, { assignmentId: created.id, endsOn: "2028-06-01" });
    expect(ended.ok).toBe(true);
    const row = await prisma.offeringTeacher.findUniqueOrThrow({ where: { id: created.id }, select: { endsOn: true } });
    expect(row.endsOn?.toISOString().slice(0, 10)).toBe("2028-06-01");
  });

  it("keeps a future class on a retired subject as a teacher conflict", async () => {
    await clearClasses();
    const actor = await director();
    const retiredGroup = await prisma.section.create({
      data: { centerId: ids.center, name: "Retired group", courseId: null },
      select: { id: true },
    });
    const openGroup = await prisma.section.create({
      data: { centerId: ids.center, name: "Open group", courseId: null },
      select: { id: true },
    });
    const retiredOffering = await createOffering(actor, { courseId: ids.courseA, sectionId: retiredGroup.id });
    const openOffering = await createOffering(actor, { courseId: ids.courseB, sectionId: openGroup.id });
    expect(retiredOffering.ok && openOffering.ok).toBe(true);
    if (!retiredOffering.ok || !openOffering.ok) return;

    try {
      expect(
        (await assignOfferingTeacher(actor, {
          offeringId: retiredOffering.offeringId,
          teacherId: ids.teacherA,
          startsOn: "2020-01-01",
        })).ok,
      ).toBe(true);
      const standing = await book(retiredGroup.id, retiredOffering.offeringId, "Still on the timetable", "18:00", "19:00");
      expect(standing.ok).toBe(true);
      if (!standing.ok) return;
      expect((await setOfferingActive(actor, retiredOffering.offeringId, false)).ok).toBe(true);

      expect(
        (await assignOfferingTeacher(actor, {
          offeringId: openOffering.offeringId,
          teacherId: ids.teacherB,
          startsOn: "2020-01-01",
        })).ok,
      ).toBe(true);
      expect((await book(openGroup.id, openOffering.offeringId, "Open group numeracy", "18:00", "19:00")).ok).toBe(true);

      const blockedAssignment = await assignOfferingTeacher(actor, {
        offeringId: openOffering.offeringId,
        teacherId: ids.teacherA,
        startsOn: "2020-01-01",
      });
      expect(blockedAssignment).toEqual({ ok: false, message: TEACHER_ASSIGNMENT_OVERLAP });
      const blockedClass = await book(ids.sectionB, ids.offeringB, "Would double-book", "18:00", "19:00");
      expect(blockedClass).toMatchObject({
        ok: false,
        message: "This time overlaps another class for a teacher of this subject. Pick a different time.",
      });
      const newClassOnRetired = await book(retiredGroup.id, retiredOffering.offeringId, "After retirement", "19:00", "20:00");
      expect(newClassOnRetired.ok).toBe(false);
      const newTeacherOnRetired = await assignOfferingTeacher(actor, {
        offeringId: retiredOffering.offeringId,
        teacherId: ids.teacherB,
        startsOn: "2020-01-01",
      });
      expect(newTeacherOnRetired.ok).toBe(false);

      const offeringRow = await prisma.courseOffering.findUniqueOrThrow({
        where: { id: retiredOffering.offeringId },
        select: { active: true },
      });
      expect(offeringRow.active).toBe(false);
      const classRow = await prisma.classSession.findUniqueOrThrow({
        where: { id: standing.sessionId },
        select: { status: true, offeringId: true },
      });
      expect(classRow).toEqual({ status: "SCHEDULED", offeringId: retiredOffering.offeringId });
      const history = await prisma.offeringTeacher.findMany({
        where: { offeringId: retiredOffering.offeringId, teacherId: ids.teacherA },
        select: { endsOn: true, accessClosed: true },
      });
      expect(history).toEqual([{ endsOn: null, accessClosed: false }]);
      expect(
        await prisma.offeringTeacher.count({
          where: { offeringId: openOffering.offeringId, teacherId: ids.teacherA },
        }),
      ).toBe(0);
      expect(await prisma.classSession.count({ where: { title: "Would double-book" } })).toBe(0);
      expect(await prisma.classSession.count({ where: { title: "After retirement" } })).toBe(0);
    } finally {
      await prisma.classSession.deleteMany({ where: { sectionId: { in: [retiredGroup.id, openGroup.id] } } });
      await prisma.offeringTeacher.deleteMany({
        where: { offeringId: { in: [retiredOffering.offeringId, openOffering.offeringId] } },
      });
      await prisma.courseOffering.deleteMany({
        where: { id: { in: [retiredOffering.offeringId, openOffering.offeringId] } },
      });
      await prisma.section.deleteMany({ where: { id: { in: [retiredGroup.id, openGroup.id] } } });
    }
  });

  it("does not let a cancelled class on a retired subject block the teacher", async () => {
    await clearClasses();
    const actor = await director();
    const retiredGroup = await prisma.section.create({
      data: { centerId: ids.center, name: "Cancelled retired group", courseId: null },
      select: { id: true },
    });
    const retiredOffering = await createOffering(actor, { courseId: ids.courseA, sectionId: retiredGroup.id });
    expect(retiredOffering.ok).toBe(true);
    if (!retiredOffering.ok) return;

    try {
      expect(
        (await assignOfferingTeacher(actor, {
          offeringId: retiredOffering.offeringId,
          teacherId: ids.teacherA,
          startsOn: "2020-01-01",
        })).ok,
      ).toBe(true);
      const standing = await book(retiredGroup.id, retiredOffering.offeringId, "Cancelled before retirement", "18:00", "19:00");
      expect(standing.ok).toBe(true);
      if (!standing.ok) return;
      const cancelled = await updateTimetableSession(actor, retiredGroup.id, standing.sessionId, {
        ...input("Cancelled before retirement", "18:00", "19:00"),
        status: "CANCELLED",
      });
      expect(cancelled.ok).toBe(true);
      expect((await setOfferingActive(actor, retiredOffering.offeringId, false)).ok).toBe(true);

      const replacement = await book(ids.sectionB, ids.offeringB, "Replacement after cancel", "18:00", "19:00");
      expect(replacement.ok).toBe(true);

      const offeringRow = await prisma.courseOffering.findUniqueOrThrow({
        where: { id: retiredOffering.offeringId },
        select: { active: true },
      });
      expect(offeringRow.active).toBe(false);
      const classRow = await prisma.classSession.findUniqueOrThrow({
        where: { id: standing.sessionId },
        select: { status: true },
      });
      expect(classRow.status).toBe("CANCELLED");
      const history = await prisma.offeringTeacher.count({
        where: { offeringId: retiredOffering.offeringId, teacherId: ids.teacherA },
      });
      expect(history).toBe(1);
    } finally {
      await prisma.classSession.deleteMany({ where: { sectionId: retiredGroup.id } });
      await prisma.classSession.deleteMany({ where: { title: "Replacement after cancel" } });
      await prisma.offeringTeacher.deleteMany({ where: { offeringId: retiredOffering.offeringId } });
      await prisma.courseOffering.deleteMany({ where: { id: retiredOffering.offeringId } });
      await prisma.section.deleteMany({ where: { id: retiredGroup.id } });
    }
  });

  it("lets only one of two simultaneous conflicting saves succeed", async () => {
    await clearClasses();
    const actor = await director();
    const [left, right] = await Promise.all([
      createTimetableSession(actor, ids.sectionA, input("Race one", "09:00", "10:00"), prisma, ids.offeringA),
      createTimetableSession(actor, ids.sectionA, input("Race two", "09:15", "10:15"), prisma, ids.offeringA),
    ]);
    expect([left, right].filter((result) => result.ok)).toHaveLength(1);
    const [teacherLeft, teacherRight] = await Promise.all([
      createTimetableSession(actor, ids.sectionA, input("Teacher race A", "13:00", "14:00"), prisma, ids.offeringA),
      createTimetableSession(actor, ids.sectionB, input("Teacher race B", "13:00", "14:00"), prisma, ids.offeringB),
    ]);
    expect([teacherLeft, teacherRight].filter((result) => result.ok)).toHaveLength(1);

    await clearClasses();
    const standing = await book(ids.sectionB, ids.offeringOther, "Standing numeracy", "15:00", "16:00");
    expect(standing.ok).toBe(true);
    const [assigned, booked] = await Promise.all([
      assignOfferingTeacher(actor, { offeringId: ids.offeringOther, teacherId: ids.teacherA, startsOn: "2020-01-01" }),
      createTimetableSession(actor, ids.sectionA, input("New literacy", "15:00", "16:00"), prisma, ids.offeringA),
    ]);
    expect([assigned.ok, booked.ok].filter(Boolean)).toHaveLength(1);

    await clearClasses();
    await prisma.offeringTeacher.deleteMany({ where: { offeringId: ids.offeringOther, teacherId: ids.teacherA } });
    const [quietA, quietB] = await Promise.all([
      createTimetableSession(actor, ids.sectionA, input("Quiet A", "08:00", "09:00"), prisma, ids.offeringA),
      createTimetableSession(actor, ids.sectionB, input("Quiet B", "08:00", "09:00"), prisma, ids.offeringOther),
    ]);
    expect(quietA.ok).toBe(true);
    expect(quietB.ok).toBe(true);
  });
});
