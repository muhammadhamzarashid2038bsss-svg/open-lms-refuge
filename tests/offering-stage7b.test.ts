import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setAccountActive } from "../lib/auth/accounts";
import { loadActor } from "../lib/auth/load-actor";
import { AMBIGUOUS_OFFERING } from "../lib/auth/offering-access";
import { listLearnerSections } from "../lib/data/courses";
import {
  assignTeacherToUnstaffedSection,
  listHandoffReports,
  listReassignmentChoices,
  listUnstaffedSections,
  readHandoffReport,
  reassignSectionTeacher,
} from "../lib/data/handoff";
import { createTimetableSession, readWeeklyTimetable, TEACHER_ASSIGNMENT_OVERLAP } from "../lib/data/timetable";
import { reviewTimetable } from "../lib/data/timetable-review";
import { prisma } from "../lib/db";
import type { TimetableInput } from "../lib/lms/timetable";
import { assertConnectedTestDatabase } from "../lib/test-db/connect";

const early = new Date("2020-01-01T00:00:00.000Z");
const today = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()));
const yesterday = new Date(today.getTime() - 86_400_000);
const tomorrow = new Date(today.getTime() + 86_400_000);
const pastClass = new Date("2026-06-01T09:00:00.000Z");
const weekOf = "2027-06-07";

describe("offering handoff, staffing, timetable links, and learner subjects", () => {
  const ids = {
    center: "",
    director: "",
    teacherA: "",
    teacherB: "",
    teacherC: "",
    teacherD: "",
    learnerUser: "",
    learner: "",
    outsiderUser: "",
    outsider: "",
    english: "",
    maths: "",
    science: "",
    art: "",
    music: "",
    quiet: "",
    delta: "",
    echo: "",
    busy: "",
    pack: "",
    englishOffering: "",
    mathsOffering: "",
    scienceOffering: "",
    artOffering: "",
    musicOffering: "",
    futureOffering: "",
    quietOffering: "",
    deltaOffering: "",
    echoOffering: "",
    busyOffering: "",
    clashOffering: "",
    week: "",
    weekEnglish: "",
    weekMaths: "",
    cards: "",
    cardEnglish: "",
    cardMaths: "",
    cardRetired: "",
    empty: "",
    legacyGroup: "",
    withdrawn: "",
    other: "",
    englishNote: "",
    mathsNote: "",
    legacyReport: "",
    englishReport: "",
    courseWide: "",
    englishFile: "",
    mathsFile: "",
    otherFile: "",
    mismatched: "",
    weekEnglishClass: "",
    weekMathsClass: "",
    reviewEnglishClass: "",
    reviewMathsClass: "",
    device: "",
  };

  async function removeCenter(centerId: string) {
    const inSection = { section: { centerId } };
    await prisma.transitionProfileNote.deleteMany({ where: { transitionProfile: { handoffReport: inSection } } });
    await prisma.transitionProfile.deleteMany({ where: { handoffReport: inSection } });
    await prisma.handoffReport.deleteMany({ where: inSection });
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.allow_demo_reset', 'on', true)`;
      await tx.progressNoteVersion.deleteMany({ where: { progressNote: inSection } });
      await tx.gradeEntryVersion.deleteMany({ where: { gradeEntry: { assignment: inSection } } });
      await tx.auditLog.deleteMany({ where: { centerId } });
    });
    await prisma.progressNote.deleteMany({ where: inSection });
    await prisma.gradeEntry.deleteMany({ where: { assignment: inSection } });
    await prisma.assignment.deleteMany({ where: inSection });
    await prisma.classSession.deleteMany({ where: inSection });
    await prisma.resource.deleteMany({ where: { course: { centerId } } });
    await prisma.offeringTeacher.deleteMany({ where: { offering: { section: { centerId } } } });
    await prisma.enrollment.deleteMany({ where: { section: { centerId } } });
    await prisma.courseOffering.deleteMany({ where: { section: { centerId } } });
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
    const leftover = await prisma.center.findMany({ where: { name: "Offering handoff centre" }, select: { id: true } });
    for (const center of leftover) await removeCenter(center.id);
    const suffix = crypto.randomUUID().slice(0, 8);
    const center = await prisma.center.create({
      data: { name: "Offering handoff centre", code: `OH${suffix}`, timezone: "UTC" },
      select: { id: true },
    });
    ids.center = center.id;
    async function user(role: "CENTER_DIRECTOR" | "TEACHER", name: string) {
      const row = await prisma.user.create({
        data: {
          centerId: center.id,
          role,
          email: `${name}-${suffix}@offering-handoff.test`,
          passwordHash: "offering-handoff-not-a-password",
          displayName: name,
          active: true,
        },
        select: { id: true },
      });
      return row.id;
    }
    async function learner(name: string, code: string) {
      return prisma.$transaction(async (tx) => {
        const account = await tx.user.create({
          data: { centerId: center.id, role: "STUDENT", displayName: name, active: true },
          select: { id: true },
        });
        const profile = await tx.learnerProfile.create({
          data: {
            userId: account.id,
            centerId: center.id,
            learnerCode: code,
            displayName: code,
            ageBand: "AGE_12_14",
            pinHash: "offering-handoff-not-a-pin",
          },
          select: { id: true },
        });
        return { userId: account.id, learnerId: profile.id };
      });
    }
    ids.director = await user("CENTER_DIRECTOR", "director");
    ids.teacherA = await user("TEACHER", "teacher-a");
    ids.teacherB = await user("TEACHER", "teacher-b");
    ids.teacherC = await user("TEACHER", "teacher-c");
    ids.teacherD = await user("TEACHER", "teacher-d");
    const enrolled = await learner("learner", `OH${suffix}`);
    const outside = await learner("outsider", `OX${suffix}`);
    ids.learnerUser = enrolled.userId;
    ids.learner = enrolled.learnerId;
    ids.outsiderUser = outside.userId;
    ids.outsider = outside.learnerId;
    async function course(title: string, code: string) {
      const row = await prisma.course.create({
        data: { centerId: center.id, title, code, academicYear: 2026, semester: "SEMESTER_1" },
        select: { id: true },
      });
      return row.id;
    }
    ids.english = await course("Pack English", `PE${suffix.slice(0, 4)}`);
    ids.maths = await course("Pack Maths", `PM${suffix.slice(0, 4)}`);
    ids.science = await course("Staff Science", `SS${suffix.slice(0, 4)}`);
    ids.art = await course("Staff Art", `SA${suffix.slice(0, 4)}`);
    ids.music = await course("Staff Music", `SM${suffix.slice(0, 4)}`);
    ids.quiet = await course("Quiet Course", `QC${suffix.slice(0, 4)}`);
    ids.delta = await course("Delta Course", `DC${suffix.slice(0, 4)}`);
    ids.echo = await course("Echo Course", `EC${suffix.slice(0, 4)}`);
    ids.busy = await course("Busy Course", `BC${suffix.slice(0, 4)}`);
    async function group(name: string, courseId: string | null = null) {
      const row = await prisma.section.create({
        data: { centerId: center.id, name, courseId },
        select: { id: true },
      });
      return row.id;
    }
    ids.pack = await group("Pack Group");
    ids.week = await group("Week Group");
    ids.cards = await group("Card Group", ids.english);
    ids.empty = await group("Empty Group");
    ids.legacyGroup = await group("Legacy Pack Group");
    ids.withdrawn = await group("Withdrawn Group");
    ids.other = await group("Other Group");
    async function offering(sectionId: string, courseId: string, active = true) {
      const row = await prisma.courseOffering.create({
        data: { sectionId, courseId, active },
        select: { id: true },
      });
      return row.id;
    }
    ids.englishOffering = await offering(ids.pack, ids.english);
    ids.mathsOffering = await offering(ids.pack, ids.maths);
    ids.scienceOffering = await offering(ids.pack, ids.science);
    ids.artOffering = await offering(ids.pack, ids.art);
    ids.musicOffering = await offering(ids.pack, ids.music);
    ids.futureOffering = await offering(ids.week, ids.science);
    ids.weekEnglish = await offering(ids.week, ids.english);
    ids.weekMaths = await offering(ids.week, ids.maths);
    ids.quietOffering = await offering(ids.other, ids.quiet);
    ids.deltaOffering = await offering(ids.other, ids.delta);
    ids.echoOffering = await offering(ids.other, ids.echo);
    ids.busyOffering = await offering(ids.other, ids.busy);
    ids.clashOffering = await offering(ids.other, ids.art);
    ids.cardEnglish = (await prisma.courseOffering.findFirstOrThrow({
      where: { sectionId: ids.cards, courseId: ids.english },
      select: { id: true },
    })).id;
    ids.cardMaths = await offering(ids.cards, ids.maths);
    ids.cardRetired = await offering(ids.cards, ids.science, false);
    await prisma.offeringTeacher.createMany({
      data: [
        { offeringId: ids.englishOffering, teacherId: ids.teacherA, startsOn: early },
        { offeringId: ids.mathsOffering, teacherId: ids.teacherA, startsOn: early },
        { offeringId: ids.scienceOffering, teacherId: ids.teacherA, startsOn: early },
        { offeringId: ids.artOffering, teacherId: ids.teacherA, startsOn: early, endsOn: yesterday },
        { offeringId: ids.musicOffering, teacherId: ids.teacherA, startsOn: early, accessClosed: true },
        { offeringId: ids.futureOffering, teacherId: ids.teacherA, startsOn: tomorrow },
        { offeringId: ids.weekEnglish, teacherId: ids.teacherA, startsOn: early },
        { offeringId: ids.weekMaths, teacherId: ids.teacherA, startsOn: early },
        { offeringId: ids.quietOffering, teacherId: ids.teacherC, startsOn: early },
        { offeringId: ids.deltaOffering, teacherId: ids.teacherD, startsOn: early },
        { offeringId: ids.echoOffering, teacherId: ids.teacherD, startsOn: early },
        { offeringId: ids.busyOffering, teacherId: ids.teacherB, startsOn: early },
      ],
    });
    await prisma.enrollment.createMany({
      data: [
        { sectionId: ids.pack, learnerId: ids.learner, status: "ACTIVE", enrolledOn: early },
        { sectionId: ids.cards, learnerId: ids.learner, status: "ACTIVE", enrolledOn: early },
        { sectionId: ids.empty, learnerId: ids.learner, status: "ACTIVE", enrolledOn: early },
        { sectionId: ids.withdrawn, learnerId: ids.learner, status: "WITHDRAWN", enrolledOn: early, withdrawnOn: yesterday },
      ],
    });
    ids.device = crypto.randomUUID();
    await prisma.device.create({ data: { id: ids.device, centerId: center.id, label: "Offering handoff phone" } });
    async function task(offeringId: string, title: string) {
      return prisma.assignment.create({
        data: {
          sectionId: ids.pack,
          offeringId,
          title,
          kind: "DIGITAL",
          dueAt: pastClass,
          maxPoints: "10.00",
          createdById: ids.teacherA,
        },
        select: { id: true },
      });
    }
    const englishTask = await task(ids.englishOffering, "Pack English homework");
    const mathsTask = await task(ids.mathsOffering, "Pack Maths homework");
    async function mark(assignmentId: string, points: string, academicNote: string) {
      await prisma.gradeEntry.create({
        data: {
          assignmentId,
          learnerId: ids.learner,
          points,
          academicNote,
          recordedById: ids.teacherA,
          deviceId: ids.device,
          versionVector: { [ids.device]: 1 },
          deviceRecordedAt: pastClass,
          syncedAt: pastClass,
          createdOffline: false,
        },
      });
    }
    await mark(englishTask.id, "8.00", "english private mark");
    await mark(mathsTask.id, "3.00", "maths private mark");
    async function note(offeringId: string, body: string, skill: "READING" | "NUMBER_SENSE") {
      const id = crypto.randomUUID();
      const versionId = crypto.randomUUID();
      await prisma.progressNote.create({
        data: {
          id,
          learnerId: ids.learner,
          sectionId: ids.pack,
          offeringId,
          authorId: ids.teacherA,
          body,
          skillGaps: [skill],
          deviceId: ids.device,
          versionVector: { [ids.device]: 1 },
          deviceRecordedAt: pastClass,
          syncedAt: pastClass,
          createdOffline: false,
        },
      });
      await prisma.progressNoteVersion.create({
        data: {
          id: versionId,
          progressNoteId: id,
          authorId: ids.teacherA,
          body,
          skillGaps: [skill],
          deviceId: ids.device,
          versionVector: { [ids.device]: 1 },
          deviceRecordedAt: pastClass,
          syncedAt: pastClass,
          createdOffline: false,
        },
      });
      return id;
    }
    ids.englishNote = await note(ids.englishOffering, "english private note", "READING");
    ids.mathsNote = await note(ids.mathsOffering, "maths private note", "NUMBER_SENSE");
    async function held(sectionId: string, offeringId: string, title: string, startsAt: Date) {
      const row = await prisma.classSession.create({
        data: {
          sectionId,
          offeringId,
          title,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 60 * 60 * 1000),
          deliveryMode: "IN_PERSON",
          status: "HELD",
        },
        select: { id: true },
      });
      return row.id;
    }
    await held(ids.pack, ids.englishOffering, "Pack English class", pastClass);
    await held(ids.pack, ids.mathsOffering, "Pack Maths class", new Date("2026-06-01T11:00:00.000Z"));
    const clashStart = new Date("2027-06-07T09:00:00.000Z");
    await held(ids.other, ids.busyOffering, "Busy class", clashStart);
    await held(ids.other, ids.clashOffering, "Clash class", clashStart);
    ids.weekEnglishClass = await held(ids.week, ids.weekEnglish, "Week English class", clashStart);
    ids.weekMathsClass = await held(ids.week, ids.weekMaths, "Week Maths class", new Date("2027-06-07T11:00:00.000Z"));
    const reviewDay = new Date(today);
    const daysUntilMonday = (8 - reviewDay.getUTCDay()) % 7 || 7;
    reviewDay.setUTCDate(reviewDay.getUTCDate() + daysUntilMonday);
    reviewDay.setUTCHours(9, 0, 0, 0);
    ids.reviewEnglishClass = await held(ids.week, ids.weekEnglish, "Review English class", reviewDay);
    ids.reviewMathsClass = await held(
      ids.week,
      ids.weekMaths,
      "Review Maths class",
      new Date(reviewDay.getTime() + 2 * 60 * 60 * 1000),
    );
    async function file(input: { courseId: string; title: string; sectionId?: string; offeringId?: string }) {
      const row = await prisma.resource.create({
        data: {
          courseId: input.courseId,
          title: input.title,
          resourceType: "TEXT",
          bodyText: input.title,
          createdById: ids.director,
          sectionId: input.sectionId,
          offeringId: input.offeringId,
        },
        select: { id: true },
      });
      return row.id;
    }
    ids.courseWide = await file({ courseId: ids.english, title: "Course wide English reading" });
    ids.englishFile = await file({
      courseId: ids.english,
      title: "English offering reading",
      sectionId: ids.week,
      offeringId: ids.weekEnglish,
    });
    ids.mathsFile = await file({
      courseId: ids.maths,
      title: "Maths offering reading",
      sectionId: ids.week,
      offeringId: ids.weekMaths,
    });
    const otherEnglish = await offering(ids.other, ids.english);
    ids.otherFile = await file({
      courseId: ids.english,
      title: "Other group English reading",
      sectionId: ids.other,
      offeringId: otherEnglish,
    });
    ids.mismatched = await file({ courseId: ids.maths, title: "Maths course wide reading" });
    await file({
      courseId: ids.maths,
      title: "Card maths reading",
      sectionId: ids.cards,
      offeringId: ids.cardMaths,
    });
    const legacy = await prisma.handoffReport.create({
      data: {
        sectionId: ids.legacyGroup,
        outgoingTeacherId: ids.teacherA,
        assignedToId: ids.teacherA,
        reason: "SECTION_REASSIGNED",
        generatedAt: pastClass,
        sourceKey: `legacy:${suffix}`,
        sectionNameSnapshot: "Legacy Pack Group",
        courseTitleSnapshot: "Several subjects",
      },
      select: { id: true, offeringId: true },
    });
    ids.legacyReport = legacy.id;
    expect(legacy.offeringId).toBeNull();
    const legacyEnglish = await offering(ids.legacyGroup, ids.english);
    await offering(ids.legacyGroup, ids.maths);
    await prisma.offeringTeacher.create({
      data: { offeringId: legacyEnglish, teacherId: ids.teacherA, startsOn: early },
    });
  }, 60000);

  afterAll(async () => {
    await assertConnectedTestDatabase();
    if (ids.center) await removeCenter(ids.center);
    await prisma.$disconnect();
  });

  async function director() {
    const actor = await loadActor(ids.director);
    if (!actor) throw new Error("missing director");
    return actor;
  }

  async function teacher(id: string) {
    const actor = await loadActor(id);
    if (!actor) throw new Error("missing teacher");
    return actor;
  }

  function sessionInput(title: string, startTime: string, endTime: string, linkedResourceId: string | null = null): TimetableInput {
    return {
      title,
      weekOf,
      weekday: "MONDAY",
      startTime,
      endTime,
      deliveryMode: "IN_PERSON",
      linkedResourceId,
    };
  }

  it("treats each offering separately for staffing", async () => {
    const lead = await director();
    const unstaffed = await listUnstaffedSections(lead);
    const unstaffedIds = unstaffed?.sections.map((row) => row.id) ?? [];
    expect(unstaffedIds).toContain(ids.artOffering);
    expect(unstaffedIds).toContain(ids.musicOffering);
    expect(unstaffedIds).toContain(ids.futureOffering);
    expect(unstaffedIds).toContain(ids.clashOffering);
    expect(unstaffedIds).not.toContain(ids.scienceOffering);
    expect(unstaffedIds).not.toContain(ids.englishOffering);
    expect(unstaffed?.sections.some((row) => row.sectionId === ids.empty)).toBe(false);
    const art = unstaffed?.sections.find((row) => row.id === ids.artOffering);
    expect(art?.courseTitle).toBe("Staff Art");
    expect(art?.sectionName).toBe("Pack Group");
    const choices = await listReassignmentChoices(lead);
    expect(choices?.sections.some((row) => row.id === ids.scienceOffering)).toBe(true);
    expect(choices?.sections.some((row) => row.id === ids.artOffering)).toBe(false);
    expect(choices?.sections.some((row) => row.id === ids.musicOffering)).toBe(false);
  });

  it("refuses a section-wide handoff when the group has two subjects", async () => {
    const lead = await director();
    const guessed = await reassignSectionTeacher(lead, {
      sectionId: ids.pack,
      outgoingTeacherId: ids.teacherA,
      incomingTeacherId: ids.teacherB,
    });
    expect(guessed).toEqual({ status: "invalid", message: AMBIGUOUS_OFFERING });
    const english = await prisma.offeringTeacher.findFirstOrThrow({
      where: { offeringId: ids.englishOffering, teacherId: ids.teacherA },
    });
    const maths = await prisma.offeringTeacher.findFirstOrThrow({
      where: { offeringId: ids.mathsOffering, teacherId: ids.teacherA },
    });
    expect(english.endsOn).toBeNull();
    expect(maths.endsOn).toBeNull();
  });

  it("keeps timetable conflict protection when a replacement teacher is assigned", async () => {
    const lead = await director();
    const before = await prisma.offeringTeacher.count({ where: { offeringId: ids.clashOffering } });
    const refused = await assignTeacherToUnstaffedSection(lead, {
      offeringId: ids.clashOffering,
      teacherId: ids.teacherB,
    });
    expect(refused).toEqual({ status: "invalid", message: TEACHER_ASSIGNMENT_OVERLAP });
    expect(await prisma.offeringTeacher.count({ where: { offeringId: ids.clashOffering } })).toBe(before);
    const busy = await prisma.offeringTeacher.findFirstOrThrow({
      where: { offeringId: ids.busyOffering, teacherId: ids.teacherB },
    });
    expect(busy.endsOn).toBeNull();
  });

  it("writes one pack per offering and leaves the other assignment open", async () => {
    const lead = await director();
    const english = await reassignSectionTeacher(lead, {
      offeringId: ids.englishOffering,
      outgoingTeacherId: ids.teacherA,
      incomingTeacherId: ids.teacherB,
    });
    expect(english.status).toBe("saved");
    if (english.status !== "saved") return;
    ids.englishReport = english.reportId;
    const mathsStill = await prisma.offeringTeacher.findFirstOrThrow({
      where: { offeringId: ids.mathsOffering, teacherId: ids.teacherA },
    });
    expect(mathsStill.endsOn).toBeNull();
    expect(mathsStill.accessClosed).toBe(false);
    const englishEnded = await prisma.offeringTeacher.findFirstOrThrow({
      where: { offeringId: ids.englishOffering, teacherId: ids.teacherA, endsOn: { not: null } },
    });
    expect(englishEnded.accessClosed).toBe(false);
    const report = await prisma.handoffReport.findUniqueOrThrow({ where: { id: english.reportId } });
    expect(report.offeringId).toBe(ids.englishOffering);
    const packed = JSON.stringify(await prisma.transitionProfile.findMany({
      where: { handoffReportId: english.reportId },
      include: { notes: true },
    }));
    expect(packed).not.toContain(ids.mathsNote);
    expect(packed).not.toContain("maths private note");
    expect(packed).not.toContain("maths private mark");
    const profile = await prisma.transitionProfile.findFirstOrThrow({
      where: { handoffReportId: english.reportId, learnerId: ids.learner },
      include: { notes: true },
    });
    expect(profile.gradeSettledCount).toBe(1);
    expect(profile.notes.map((note) => note.progressNoteId)).toEqual([ids.englishNote]);
    expect(profile.skillGaps).toEqual(["READING"]);
    const maths = await reassignSectionTeacher(lead, {
      offeringId: ids.mathsOffering,
      outgoingTeacherId: ids.teacherA,
      incomingTeacherId: ids.teacherB,
    });
    expect(maths.status).toBe("saved");
    if (maths.status !== "saved") return;
    const second = await prisma.handoffReport.findUniqueOrThrow({ where: { id: maths.reportId } });
    expect(second.offeringId).toBe(ids.mathsOffering);
    expect(second.id).not.toBe(english.reportId);
    const englishAgain = await prisma.handoffReport.findUniqueOrThrow({ where: { id: english.reportId } });
    expect(englishAgain.offeringId).toBe(ids.englishOffering);
  });

  it("does not invent an offering for an old section-wide pack, and hides that pack from a teacher", async () => {
    const stored = await prisma.handoffReport.findUniqueOrThrow({ where: { id: ids.legacyReport } });
    expect(stored.offeringId).toBeNull();
    const teacherA = await teacher(ids.teacherA);
    const listed = await listHandoffReports(teacherA);
    expect(listed?.some((row) => row.id === ids.legacyReport)).toBe(false);
    expect(await readHandoffReport(teacherA, ids.legacyReport, "view")).toBeNull();
    const lead = await director();
    const opened = await readHandoffReport(lead, ids.legacyReport, "view");
    expect(opened?.id).toBe(ids.legacyReport);
    expect(opened?.courseTitle).toBe("Several subjects");
    const after = await prisma.handoffReport.findUniqueOrThrow({ where: { id: ids.legacyReport } });
    expect(after.offeringId).toBeNull();
  });

  it("closes only the deactivated teacher's current offering assignments", async () => {
    const lead = await director();
    const quietBefore = await prisma.offeringTeacher.findFirstOrThrow({
      where: { offeringId: ids.quietOffering, teacherId: ids.teacherC },
    });
    const switched = await setAccountActive(lead, ids.teacherD, false, null);
    expect(switched.status).toBe("saved");
    const closed = await prisma.offeringTeacher.findMany({
      where: { teacherId: ids.teacherD },
      select: { offeringId: true, accessClosed: true, endsOn: true },
    });
    expect(closed).toHaveLength(2);
    expect(closed.every((row) => row.accessClosed && row.endsOn)).toBe(true);
    expect(closed.map((row) => row.offeringId).sort()).toEqual([ids.deltaOffering, ids.echoOffering].sort());
    const reports = await prisma.handoffReport.findMany({
      where: { outgoingTeacherId: ids.teacherD, reason: "TEACHER_DEACTIVATED" },
      select: { offeringId: true },
    });
    expect(reports.map((row) => row.offeringId).sort()).toEqual([ids.deltaOffering, ids.echoOffering].sort());
    const quietAfter = await prisma.offeringTeacher.findFirstOrThrow({
      where: { offeringId: ids.quietOffering, teacherId: ids.teacherC },
    });
    expect(quietAfter.endsOn).toBeNull();
    expect(quietAfter.accessClosed).toBe(quietBefore.accessClosed);
    const legacy = await prisma.handoffReport.findUniqueOrThrow({ where: { id: ids.legacyReport } });
    expect(legacy.offeringId).toBeNull();
  });

  it("links a lesson only to the selected offering", async () => {
    const lead = await director();
    const owner = await teacher(ids.teacherA);
    const wide = await createTimetableSession(
      owner,
      ids.week,
      sessionInput("Linked course wide", "13:00", "14:00", ids.courseWide),
      prisma,
      ids.weekEnglish,
    );
    expect(wide.ok).toBe(true);
    const own = await createTimetableSession(
      owner,
      ids.week,
      sessionInput("Linked own file", "14:00", "15:00", ids.englishFile),
      prisma,
      ids.weekEnglish,
    );
    expect(own.ok).toBe(true);
    const otherOffering = await createTimetableSession(
      owner,
      ids.week,
      sessionInput("Linked other subject", "15:00", "16:00", ids.mathsFile),
      prisma,
      ids.weekEnglish,
    );
    expect(otherOffering).toMatchObject({ ok: false, message: "That lesson is not part of this section." });
    const otherCourse = await createTimetableSession(
      owner,
      ids.week,
      sessionInput("Linked other course", "16:00", "17:00", ids.mismatched),
      prisma,
      ids.weekEnglish,
    );
    expect(otherCourse).toMatchObject({ ok: false, message: "That lesson is not part of this section." });
    const otherGroup = await createTimetableSession(
      owner,
      ids.week,
      sessionInput("Linked other group", "17:00", "18:00", ids.otherFile),
      prisma,
      ids.weekEnglish,
    );
    expect(otherGroup).toMatchObject({ ok: false, message: "That lesson is not part of this section." });
    const forged = await createTimetableSession(
      owner,
      ids.week,
      sessionInput("Linked forged file", "18:00", "19:00", crypto.randomUUID()),
      prisma,
      ids.weekEnglish,
    );
    expect(forged).toMatchObject({ ok: false });
    const chosen = await readWeeklyTimetable(owner, ids.week, weekOf);
    expect(chosen.kind).toBe("choose-offering");
    const englishWeek = await readWeeklyTimetable(owner, ids.week, weekOf, new Date(), prisma, ids.weekEnglish);
    expect(englishWeek.kind).toBe("ok");
    if (englishWeek.kind !== "ok") return;
    const titles = englishWeek.timetable.days.flatMap((day) => day.sessions.map((session) => session.title));
    expect(titles).toContain("Week English class");
    expect(titles).not.toContain("Week Maths class");
    const review = await readWeeklyTimetable(lead, ids.week, weekOf);
    expect(review.kind).toBe("ok");
    if (review.kind !== "ok") return;
    const labelled = review.timetable.days.flatMap((day) => day.sessions);
    expect(labelled.find((session) => session.id === ids.weekEnglishClass)?.subjectLabel).toBe("Pack English");
    expect(labelled.find((session) => session.id === ids.weekMathsClass)?.subjectLabel).toBe("Pack Maths");
    const centreReview = await reviewTimetable(lead, {});
    const reviewed = new Map((centreReview ?? []).map((row) => [row.id, row.courseTitle]));
    expect(reviewed.get(ids.reviewEnglishClass)).toBe("Pack English");
    expect(reviewed.get(ids.reviewMathsClass)).toBe("Pack Maths");
  });

  it("shows every active subject on a learner group card and keeps enrolment required", async () => {
    const learner = await loadActor(ids.learnerUser);
    if (!learner) throw new Error("missing learner");
    const outsider = await loadActor(ids.outsiderUser);
    if (!outsider) throw new Error("missing outsider");
    const sections = await listLearnerSections(learner);
    const card = sections.find((section) => section.id === ids.cards);
    expect(card?.activeOfferings.map((offering) => offering.courseTitle).sort()).toEqual(["Pack English", "Pack Maths"]);
    expect(card?.courseTitle).toBe("Pack English, Pack Maths");
    expect(card?.activeOfferings.some((offering) => offering.id === ids.cardRetired)).toBe(false);
    expect(card?.resources.map((resource) => resource.title)).toContain("Card maths reading");
    expect(card?.resources.map((resource) => resource.title)).not.toContain("Other group English reading");
    const empty = sections.find((section) => section.id === ids.empty);
    expect(empty?.courseTitle).toBe("No subject linked yet");
    expect(empty?.activeOfferings).toEqual([]);
    expect(sections.some((section) => section.id === ids.withdrawn)).toBe(false);
    expect(sections.some((section) => section.id === ids.week)).toBe(false);
    expect(await listLearnerSections(outsider)).toEqual([]);
  });
});
