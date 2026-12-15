import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadActor } from "../lib/auth/load-actor";
import { navigationFor } from "../lib/navigation";
import { recordAttendance } from "../lib/data/attendance";
import { createAssignment, loadSectionGradebook } from "../lib/data/assignments";
import { createCourse, createResource, createSection } from "../lib/data/courses";
import { assignOfferingTeacher, createOffering } from "../lib/data/offerings";
import { acceptRecordBatch } from "../lib/data/sync-records";
import { acceptSyncBatch } from "../lib/data/sync-attendance";
import { listAssignedOfferings, readAssignedOffering } from "../lib/data/teacher-offerings";
import { createTimetableSession, readWeeklyTimetable } from "../lib/data/timetable";
import { prisma } from "../lib/db";
import { assertConnectedTestDatabase } from "../lib/test-db/connect";

const week = "2026-06-15";
const recordedAt = "2026-06-15T08:05:00.000Z";

describe("teacher work follows the assigned subject", () => {
  const ids = {
    center: "",
    director: "",
    englishTeacher: "",
    mathsTeacher: "",
    endedTeacher: "",
    closedTeacher: "",
    learnerId: "",
    learnerUser: "",
    english: "",
    maths: "",
    science: "",
    group: "",
    otherGroup: "",
    englishOffering: "",
    mathsOffering: "",
    scienceOffering: "",
    englishSession: "",
    mathsSession: "",
    englishTask: "",
    mathsTask: "",
  };
  const phones = new Set<string>();

  async function removeCenter(centerId: string) {
    const inSection = { section: { centerId } };
    await prisma.syncConflict.deleteMany({
      where: {
        OR: [
          { gradeEntry: { assignment: inSection } },
          { progressNote: inSection },
        ],
      },
    });
    await prisma.jsonSyncItem.deleteMany({ where: { device: { centerId } } });
    await prisma.jsonSyncBatch.deleteMany({ where: { centerId } });
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.allow_demo_reset', 'on', true)`;
      await tx.attendanceRecord.deleteMany({ where: { session: inSection } });
      await tx.progressNoteVersion.deleteMany({ where: { progressNote: inSection } });
      await tx.progressNote.deleteMany({ where: inSection });
      await tx.gradeEntryVersion.deleteMany({ where: { gradeEntry: { assignment: inSection } } });
      await tx.auditLog.deleteMany({ where: { centerId } });
    });
    await prisma.gradeEntry.deleteMany({ where: { assignment: inSection } });
    await prisma.assignment.deleteMany({ where: { OR: [inSection, { createdBy: { centerId } }] } });
    await prisma.classSession.deleteMany({ where: inSection });
    await prisma.resource.deleteMany({ where: { course: { centerId } } });
    await prisma.offeringTeacher.deleteMany({ where: { offering: { section: { centerId } } } });
    await prisma.sectionTeacher.deleteMany({ where: { section: { centerId } } });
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
    const leftover = await prisma.center.findMany({
      where: { name: "Teacher workflow centre" },
      select: { id: true },
    });
    for (const center of leftover) await removeCenter(center.id);
    const suffix = crypto.randomUUID().slice(0, 8);
    const center = await prisma.center.create({
      data: { name: "Teacher workflow centre", code: `TW${suffix}`, timezone: "UTC" },
      select: { id: true },
    });
    ids.center = center.id;

    async function staff(role: "TEACHER" | "CENTER_DIRECTOR", email: string) {
      const user = await prisma.user.create({
        data: { centerId: center.id, role, email, passwordHash: "teacher-workflow-not-a-password", displayName: email, active: true },
        select: { id: true },
      });
      return user.id;
    }
    ids.director = await staff("CENTER_DIRECTOR", `director-${suffix}@teacher-workflow.test`);
    ids.englishTeacher = await staff("TEACHER", `english-${suffix}@teacher-workflow.test`);
    ids.mathsTeacher = await staff("TEACHER", `maths-${suffix}@teacher-workflow.test`);
    ids.endedTeacher = await staff("TEACHER", `ended-${suffix}@teacher-workflow.test`);
    ids.closedTeacher = await staff("TEACHER", `closed-${suffix}@teacher-workflow.test`);
    const learner = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { centerId: center.id, role: "STUDENT", active: true },
        select: { id: true },
      });
      const profile = await tx.learnerProfile.create({
        data: {
          userId: user.id,
          centerId: center.id,
          learnerCode: `TW${suffix}`,
          displayName: "Workflow Learner",
          ageBand: "AGE_12_14",
          pinHash: "teacher-workflow-not-a-pin",
        },
        select: { id: true },
      });
      return { userId: user.id, learnerId: profile.id };
    });
    ids.learnerUser = learner.userId;
    ids.learnerId = learner.learnerId;

    async function course(title: string, code: string) {
      const row = await prisma.course.create({
        data: { centerId: center.id, title, code, academicYear: 2026, semester: "SEMESTER_1" },
        select: { id: true },
      });
      return row.id;
    }
    ids.english = await course("Morning English", `EN${suffix.slice(0, 4)}`);
    ids.maths = await course("Morning Maths", `MA${suffix.slice(0, 4)}`);
    ids.science = await course("Morning Science", `SC${suffix.slice(0, 4)}`);
    const group = await prisma.section.create({
      data: { centerId: center.id, name: "Morning Group", courseId: null },
      select: { id: true },
    });
    const other = await prisma.section.create({
      data: { centerId: center.id, name: "Other Group", courseId: null },
      select: { id: true },
    });
    ids.group = group.id;
    ids.otherGroup = other.id;
    const english = await prisma.courseOffering.create({
      data: { sectionId: group.id, courseId: ids.english, active: true },
      select: { id: true },
    });
    const maths = await prisma.courseOffering.create({
      data: { sectionId: group.id, courseId: ids.maths, active: true },
      select: { id: true },
    });
    const science = await prisma.courseOffering.create({
      data: { sectionId: group.id, courseId: ids.science, active: false },
      select: { id: true },
    });
    ids.englishOffering = english.id;
    ids.mathsOffering = maths.id;
    ids.scienceOffering = science.id;
    const startsOn = new Date("2026-01-01T00:00:00.000Z");
    await prisma.offeringTeacher.createMany({
      data: [
        { offeringId: english.id, teacherId: ids.englishTeacher, startsOn, endsOn: null },
        { offeringId: maths.id, teacherId: ids.englishTeacher, startsOn, endsOn: null },
        { offeringId: maths.id, teacherId: ids.mathsTeacher, startsOn, endsOn: null },
        { offeringId: english.id, teacherId: ids.endedTeacher, startsOn, endsOn: new Date("2026-06-01T00:00:00.000Z") },
        { offeringId: english.id, teacherId: ids.closedTeacher, startsOn, endsOn: null, accessClosed: true },
        { offeringId: science.id, teacherId: ids.englishTeacher, startsOn, endsOn: null },
      ],
    });
    await prisma.enrollment.create({
      data: { sectionId: group.id, learnerId: ids.learnerId, status: "ACTIVE", enrolledOn: new Date("2026-01-06T00:00:00.000Z") },
    });
    const englishSession = await prisma.classSession.create({
      data: {
        sectionId: group.id,
        offeringId: english.id,
        title: "English class",
        startsAt: new Date("2026-06-15T08:00:00.000Z"),
        endsAt: new Date("2026-06-15T09:00:00.000Z"),
        deliveryMode: "IN_PERSON",
        status: "SCHEDULED",
      },
      select: { id: true },
    });
    const mathsSession = await prisma.classSession.create({
      data: {
        sectionId: group.id,
        offeringId: maths.id,
        title: "Maths class",
        startsAt: new Date("2026-06-15T10:00:00.000Z"),
        endsAt: new Date("2026-06-15T11:00:00.000Z"),
        deliveryMode: "IN_PERSON",
        status: "SCHEDULED",
      },
      select: { id: true },
    });
    ids.englishSession = englishSession.id;
    ids.mathsSession = mathsSession.id;
    const englishTask = await prisma.assignment.create({
      data: {
        sectionId: group.id,
        offeringId: english.id,
        title: "English task",
        kind: "PAPER",
        maxPoints: "20",
        createdById: ids.englishTeacher,
      },
      select: { id: true },
    });
    const mathsTask = await prisma.assignment.create({
      data: {
        sectionId: group.id,
        offeringId: maths.id,
        title: "Maths task",
        kind: "PAPER",
        maxPoints: "20",
        createdById: ids.mathsTeacher,
      },
      select: { id: true },
    });
    ids.englishTask = englishTask.id;
    ids.mathsTask = mathsTask.id;
    await prisma.resource.create({
      data: {
        courseId: ids.english,
        sectionId: null,
        offeringId: null,
        createdById: ids.director,
        title: "English for every group",
        resourceType: "TEXT",
        bodyText: "Shared English reading.",
      },
    });
    await prisma.resource.create({
      data: {
        courseId: ids.english,
        sectionId: group.id,
        offeringId: english.id,
        createdById: ids.director,
        title: "English for this group",
        resourceType: "TEXT",
        bodyText: "Morning English only.",
      },
    });
    await prisma.resource.create({
      data: {
        courseId: ids.maths,
        sectionId: group.id,
        offeringId: maths.id,
        createdById: ids.director,
        title: "Maths for this group",
        resourceType: "TEXT",
        bodyText: "Morning Maths only.",
      },
    });
  });

  afterAll(async () => {
    if (ids.center) await removeCenter(ids.center);
  });

  async function actor(userId: string) {
    const loaded = await loadActor(userId);
    if (!loaded) throw new Error("missing actor");
    return loaded;
  }

  it("lists each assigned subject separately and hides ended, closed, and inactive ones", async () => {
    const both = await listAssignedOfferings(await actor(ids.englishTeacher));
    expect(both.map((offering) => offering.label)).toEqual([
      "Morning English — Morning Group",
      "Morning Maths — Morning Group",
    ]);
    expect(both.map((offering) => offering.id)).not.toContain(ids.scienceOffering);
    const mathsOnly = await listAssignedOfferings(await actor(ids.mathsTeacher));
    expect(mathsOnly.map((offering) => offering.label)).toEqual(["Morning Maths — Morning Group"]);
    expect(await listAssignedOfferings(await actor(ids.endedTeacher))).toEqual([]);
    expect(await listAssignedOfferings(await actor(ids.closedTeacher))).toEqual([]);
  });

  it("does not open another subject in the same group", async () => {
    const maths = await actor(ids.mathsTeacher);
    expect(await readAssignedOffering(maths, ids.englishOffering)).toBeNull();
    expect(await readAssignedOffering(maths, crypto.randomUUID())).toBeNull();
    const book = await loadSectionGradebook(maths, ids.group, ids.englishOffering);
    expect(book).toBeNull();
    const week = await readWeeklyTimetable(maths, ids.group, "2026-06-15", new Date("2026-06-15T12:00:00.000Z"), prisma, ids.englishOffering);
    expect(week.kind).toBe("hidden");
  });

  it("shows course-wide material and this subject's material only", async () => {
    const maths = await readAssignedOffering(await actor(ids.mathsTeacher), ids.mathsOffering);
    expect(maths?.resources.map((resource) => resource.title).sort()).toEqual(["Maths for this group"]);
    const english = await readAssignedOffering(await actor(ids.englishTeacher), ids.englishOffering);
    expect(english?.resources.map((resource) => resource.title).sort()).toEqual([
      "English for every group",
      "English for this group",
    ]);
    const added = await createResource(await actor(ids.mathsTeacher), {
      courseId: ids.maths,
      offeringId: ids.mathsOffering,
      sectionId: ids.otherGroup,
      title: "Maths extra sheet",
      resourceType: "TEXT",
      bodyText: "Only this subject.",
    });
    expect(added.ok).toBe(false);
    const saved = await createResource(await actor(ids.mathsTeacher), {
      courseId: ids.maths,
      offeringId: ids.mathsOffering,
      title: "Maths extra sheet",
      resourceType: "TEXT",
      bodyText: "Only this subject.",
    });
    expect(saved.ok).toBe(true);
    const again = await readAssignedOffering(await actor(ids.mathsTeacher), ids.mathsOffering);
    expect(again?.resources.map((resource) => resource.title)).toContain("Maths extra sheet");
    const stored = await prisma.resource.findFirst({
      where: { title: "Maths extra sheet", courseId: ids.maths },
      select: { offeringId: true, sectionId: true },
    });
    expect(stored).toEqual({ offeringId: ids.mathsOffering, sectionId: ids.group });
    const englishAfter = await readAssignedOffering(await actor(ids.englishTeacher), ids.englishOffering);
    expect(englishAfter?.resources.map((resource) => resource.title)).not.toContain("Maths extra sheet");
  });

  it("does not let a teacher create a course, group, subject, or teacher assignment", async () => {
    const teacher = await actor(ids.mathsTeacher);
    expect((await createCourse(teacher, { title: "Secret course", code: "SEC-1", academicYear: 2026, semester: "SEMESTER_1" })).ok).toBe(false);
    expect((await createSection(teacher, ids.maths, "New group")).ok).toBe(false);
    expect((await createOffering(teacher, { courseId: ids.science, sectionId: ids.otherGroup })).ok).toBe(false);
    expect((await assignOfferingTeacher(teacher, { offeringId: ids.englishOffering, teacherId: ids.mathsTeacher, startsOn: "2026-06-01" })).ok).toBe(false);
  });

  it("limits attendance and a new class to the selected subject", async () => {
    const maths = await actor(ids.mathsTeacher);
    const opened = await readWeeklyTimetable(maths, ids.group, week, new Date("2026-06-15T12:00:00.000Z"), prisma, ids.mathsOffering);
    expect(opened.kind).toBe("ok");
    if (opened.kind !== "ok") return;
    const titles = opened.timetable.days.flatMap((day) => day.sessions.map((session) => session.title));
    expect(titles).toEqual(["Maths class"]);
    expect(opened.timetable.courseTitle).toBe("Morning Maths");
    const wrong = await recordAttendance(maths, ids.group, ids.englishSession, [
      { learnerId: ids.learnerId, status: "PRESENT", reasonCode: null, clientEventId: "workflow-wrong-attendance", recordedAt },
    ]);
    expect(wrong.ok).toBe(false);
    const right = await recordAttendance(maths, ids.group, ids.mathsSession, [
      { learnerId: ids.learnerId, status: "PRESENT", reasonCode: null, clientEventId: "workflow-right-attendance", recordedAt },
    ]);
    expect(right.ok).toBe(true);
    const forged = await recordAttendance(maths, ids.group, crypto.randomUUID(), [
      { learnerId: ids.learnerId, status: "PRESENT", reasonCode: null, clientEventId: "workflow-forged-session", recordedAt },
    ]);
    expect(forged.ok).toBe(false);
    await expect(prisma.classSession.create({
      data: {
        sectionId: ids.group,
        title: "Guessed class",
        startsAt: new Date("2026-06-16T08:00:00.000Z"),
        endsAt: new Date("2026-06-16T09:00:00.000Z"),
        deliveryMode: "IN_PERSON",
      },
    })).rejects.toThrow();
    const inactive = await createTimetableSession(
      await actor(ids.englishTeacher),
      ids.group,
      {
        title: "Retired science",
        weekday: "TUESDAY",
        startTime: "08:00",
        endTime: "09:00",
        weekOf: week,
        deliveryMode: "IN_PERSON",
        meetingUrl: null,
        linkedResourceId: null,
      },
      prisma,
      ids.scienceOffering,
    );
    expect(inactive.ok).toBe(false);
  });

  it("keeps an older phone attendance event that names the class, not the subject", async () => {
    const maths = await actor(ids.mathsTeacher);
    const phone = crypto.randomUUID();
    phones.add(phone);
    const accepted = await acceptSyncBatch(maths, {
      version: 1,
      localDeviceId: phone,
      events: [{
        clientEventId: "workflow-offline-maths",
        sectionId: ids.group,
        classSessionId: ids.mathsSession,
        learnerId: ids.learnerId,
        status: "ABSENT",
        reasonCode: "ILLNESS",
        recordedAt,
        sequence: 1,
        correctsClientEventId: null,
        correctsServerEventId: null,
      }],
    }, 400);
    expect(accepted.status).toBe(200);
    expect(accepted.body).toMatchObject({ results: [{ clientEventId: "workflow-offline-maths", outcome: "accepted" }] });
    const stored = await prisma.attendanceRecord.findFirst({
      where: { clientEventId: "workflow-offline-maths" },
      select: { id: true },
    });
    expect(stored).not.toBeNull();
    const otherPhone = crypto.randomUUID();
    phones.add(otherPhone);
    const refused = await acceptSyncBatch(maths, {
      version: 1,
      localDeviceId: otherPhone,
      events: [{
        clientEventId: "workflow-offline-english",
        sectionId: ids.group,
        classSessionId: ids.englishSession,
        learnerId: ids.learnerId,
        status: "PRESENT",
        reasonCode: null,
        recordedAt,
        sequence: 1,
        correctsClientEventId: null,
        correctsServerEventId: null,
      }],
    }, 400);
    expect(refused.status).toBe(200);
    const results = (refused.body as { results?: { outcome?: string }[] }).results ?? [];
    expect(results[0]?.outcome).toBe("rejected");
    expect(await prisma.attendanceRecord.count({ where: { clientEventId: "workflow-offline-english" } })).toBe(0);
  });

  it("keeps assignments, grades, and notes inside the selected subject", async () => {
    const maths = await actor(ids.mathsTeacher);
    const english = await actor(ids.englishTeacher);
    const mathsBook = await loadSectionGradebook(maths, ids.group, ids.mathsOffering);
    expect(mathsBook?.assignments.map((assignment) => assignment.title)).toEqual(["Maths task"]);
    expect(await loadSectionGradebook(english, ids.group)).toBeNull();
    const englishBook = await loadSectionGradebook(english, ids.group, ids.englishOffering);
    expect(englishBook?.assignments.map((assignment) => assignment.title)).toEqual(["English task"]);
    expect((await createAssignment(maths, {
      sectionId: ids.group,
      offeringId: ids.englishOffering,
      title: "Crossed task",
      kind: "PAPER",
      maxPoints: "10",
    })).ok).toBe(false);
    expect((await createAssignment(maths, {
      sectionId: ids.otherGroup,
      offeringId: ids.mathsOffering,
      title: "Mismatched group",
      kind: "PAPER",
      maxPoints: "10",
    })).ok).toBe(false);
    expect((await createAssignment(maths, {
      sectionId: ids.group,
      offeringId: crypto.randomUUID(),
      title: "Forged subject",
      kind: "PAPER",
      maxPoints: "10",
    })).ok).toBe(false);
    expect((await createAssignment(english, {
      sectionId: ids.group,
      offeringId: ids.scienceOffering,
      title: "Retired task",
      kind: "PAPER",
      maxPoints: "10",
    })).ok).toBe(false);
    const saved = await createAssignment(maths, {
      sectionId: ids.group,
      offeringId: ids.mathsOffering,
      title: "Maths paper",
      kind: "PAPER",
      maxPoints: "10",
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const row = await prisma.assignment.findUnique({ where: { id: saved.assignmentId }, select: { offeringId: true, sectionId: true } });
    expect(row).toEqual({ offeringId: ids.mathsOffering, sectionId: ids.group });

    const phone = crypto.randomUUID();
    phones.add(phone);
    const grade = await acceptRecordBatch(maths, {
      version: 1,
      localDeviceId: phone,
      mutations: [{
        entityType: "GRADE_ENTRY",
        clientMutationId: "workflow-grade-1",
        recordId: crypto.randomUUID(),
        assignmentId: ids.englishTask,
        learnerId: ids.learnerId,
        points: "4.00",
        academicNote: null,
        versionVector: { [phone]: 1 },
        deviceRecordedAt: recordedAt,
        createdOffline: true,
      }],
    }, 500);
    expect(JSON.stringify(grade.body)).toContain("forbidden");
    const notePhone = crypto.randomUUID();
    phones.add(notePhone);
    const ambiguous = await acceptRecordBatch(maths, {
      version: 1,
      localDeviceId: notePhone,
      mutations: [{
        entityType: "PROGRESS_NOTE",
        clientMutationId: "workflow-note-old",
        recordId: crypto.randomUUID(),
        sectionId: ids.group,
        learnerId: ids.learnerId,
        body: "This older note does not name a subject.",
        skillGaps: [],
        customSkillLabel: null,
        customSkillTagId: null,
        versionVector: { [notePhone]: 1 },
        deviceRecordedAt: recordedAt,
        createdOffline: true,
      }],
    }, 700);
    expect(JSON.stringify(ambiguous.body)).toContain("ambiguous_offering");
    const named = await acceptRecordBatch(maths, {
      version: 1,
      localDeviceId: notePhone,
      mutations: [{
        entityType: "PROGRESS_NOTE",
        clientMutationId: "workflow-note-maths",
        recordId: crypto.randomUUID(),
        sectionId: ids.group,
        learnerId: ids.learnerId,
        body: "Maths note for this learner.",
        skillGaps: [],
        customSkillLabel: null,
        customSkillTagId: null,
        offeringId: ids.mathsOffering,
        versionVector: { [notePhone]: 1 },
        deviceRecordedAt: recordedAt,
        createdOffline: true,
      }],
    }, 800);
    expect(JSON.stringify(named.body)).toContain("accepted");
    const crossed = await acceptRecordBatch(maths, {
      version: 1,
      localDeviceId: notePhone,
      mutations: [{
        entityType: "PROGRESS_NOTE",
        clientMutationId: "workflow-note-english",
        recordId: crypto.randomUUID(),
        sectionId: ids.group,
        learnerId: ids.learnerId,
        body: "English note that should be refused.",
        skillGaps: [],
        customSkillLabel: null,
        customSkillTagId: null,
        offeringId: ids.englishOffering,
        versionVector: { [notePhone]: 1 },
        deviceRecordedAt: recordedAt,
        createdOffline: true,
      }],
    }, 800);
    expect(JSON.stringify(crossed.body)).toContain("forbidden");
    const forgedLearner = await acceptRecordBatch(maths, {
      version: 1,
      localDeviceId: notePhone,
      mutations: [{
        entityType: "PROGRESS_NOTE",
        clientMutationId: "workflow-note-forged",
        recordId: crypto.randomUUID(),
        sectionId: ids.group,
        learnerId: crypto.randomUUID(),
        body: "Unknown learner.",
        skillGaps: [],
        customSkillLabel: null,
        customSkillTagId: null,
        offeringId: ids.mathsOffering,
        versionVector: { [notePhone]: 1 },
        deviceRecordedAt: recordedAt,
        createdOffline: true,
      }],
    }, 800);
    expect(JSON.stringify(forgedLearner.body)).toContain("not_enrolled");
    const notes = await prisma.progressNote.findMany({
      where: { sectionId: ids.group },
      select: { offeringId: true, body: true },
    });
    expect(notes.map((note) => note.offeringId)).toEqual([ids.mathsOffering]);
    expect(notes.some((note) => note.body.includes("English"))).toBe(false);
  });

  it("sends each teacher navigation item to a real page", () => {
    const links = navigationFor("TEACHER").items.map((item) => [item.label, item.href]);
    expect(links).toEqual([
      ["Home", "/teacher"],
      ["My sections", "/teacher/sections"],
      ["Attendance", "/teacher/attendance"],
      ["Gradebook", "/teacher/gradebook"],
      ["Spreadsheet tools", "/spreadsheet"],
      ["Materials", "/courses"],
      ["Save a grade or note", "/teacher/records"],
      ["Conflicts", "/teacher/conflicts"],
      ["Handoff reports", "/handoff"],
      ["This phone", "/teacher#this-phone"],
    ]);
  });
});
