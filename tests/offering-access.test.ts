import { afterAll, describe, expect, it } from "vitest";
import { loadActor } from "../lib/auth/load-actor";
import { authorizeOffering, AMBIGUOUS_OFFERING, OFFERING_INACTIVE } from "../lib/auth/offering-access";
import { createAssignment, loadSectionGradebook } from "../lib/data/assignments";
import { beginCourseUpload, prismaCourseFileDb } from "../lib/data/course-files";
import { createCourse, createResource, readCourse } from "../lib/data/courses";
import { acceptNoteViewBatch } from "../lib/data/note-view-sync";
import { readProgressNote } from "../lib/data/progress-notes";
import { prismaSubmissionDb } from "../lib/data/submission-db";
import { downloadSubmission } from "../lib/data/submissions";
import { createTimetableSession } from "../lib/data/timetable";
import { prisma } from "../lib/db";
import { assertConnectedTestDatabase } from "../lib/test-db/connect";
import type { StorageAdapter } from "../lib/storage/types";

const now = new Date("2026-06-15T12:00:00.000Z");
const openStart = new Date("2026-01-01T00:00:00.000Z");
const endedOn = new Date("2026-02-01T00:00:00.000Z");

describe("course offering authorization", () => {
  const ids: {
    centerId: string;
    otherCenterId: string;
    mathId: string;
    englishId: string;
    sectionId: string;
    singleSectionId: string;
    mathOfferingId: string;
    englishOfferingId: string;
    singleOfferingId: string;
    teacherA: string;
    teacherB: string;
    teacherEnded: string;
    teacherClosed: string;
    teacherNone: string;
    director: string;
    otherDirector: string;
    admin: string;
    learner: string;
    otherLearner: string;
    deviceId: string;
    noteId: string;
    courseWideId: string;
    mathResourceId: string;
    englishAssignmentId: string;
  } = {
    centerId: "",
    otherCenterId: "",
    mathId: "",
    englishId: "",
    sectionId: "",
    singleSectionId: "",
    mathOfferingId: "",
    englishOfferingId: "",
    singleOfferingId: "",
    teacherA: "",
    teacherB: "",
    teacherEnded: "",
    teacherClosed: "",
    teacherNone: "",
    director: "",
    otherDirector: "",
    admin: "",
    learner: "",
    otherLearner: "",
    deviceId: "",
    noteId: "",
    courseWideId: "",
    mathResourceId: "",
    englishAssignmentId: "",
  };

  async function removeCenter(centerId: string) {
    // Audit rows and note history are append-only. The reset switch is local
    // to this transaction, the same switch the other database tests use.
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.allow_demo_reset', 'on', true)`;
      await tx.auditLog.deleteMany({ where: { centerId } });
      await tx.progressNoteVersion.deleteMany({ where: { progressNote: { section: { centerId } } } });
    });
    await prisma.progressNote.deleteMany({ where: { section: { centerId } } });
    await prisma.fileUploadQueueItem.deleteMany({ where: { submission: { assignment: { section: { centerId } } } } });
    await prisma.submission.deleteMany({ where: { assignment: { section: { centerId } } } });
    await prisma.resource.deleteMany({ where: { course: { centerId } } });
    await prisma.assignment.deleteMany({ where: { section: { centerId } } });
    await prisma.classSession.deleteMany({ where: { section: { centerId } } });
    await prisma.offeringTeacher.deleteMany({ where: { offering: { section: { centerId } } } });
    await prisma.sectionTeacher.deleteMany({ where: { section: { centerId } } });
    await prisma.enrollment.deleteMany({ where: { section: { centerId } } });
    await prisma.section.deleteMany({ where: { centerId } });
    await prisma.course.deleteMany({ where: { centerId } });
    await prisma.jsonSyncItem.deleteMany({ where: { device: { centerId } } });
    await prisma.jsonSyncBatch.deleteMany({ where: { centerId } });
    await prisma.device.deleteMany({ where: { centerId } });
    await prisma.$transaction(async (tx) => {
      await tx.learnerProfile.deleteMany({ where: { centerId } });
      await tx.user.deleteMany({ where: { centerId } });
    });
    await prisma.center.deleteMany({ where: { id: centerId } });
  }

  afterAll(async () => {
    await assertConnectedTestDatabase();
    const centers = await prisma.center.findMany({
      where: { name: { in: ["Offering test", "Other offering centre", "Offering edge"] } },
      select: { id: true },
    });
    for (const center of centers) await removeCenter(center.id);
    await prisma.$disconnect();
  });

  async function person(centerId: string, role: "TEACHER" | "CENTER_DIRECTOR" | "ADMIN" | "STUDENT", email: string) {
    const user = await prisma.user.create({
      data: {
        centerId,
        role,
        email: role === "STUDENT" ? null : email,
        passwordHash: role === "STUDENT" ? null : "offering-test-not-a-password",
        displayName: role === "STUDENT" ? null : email,
        active: true,
      },
      select: { id: true },
    });
    return user.id;
  }

  async function learnerAccount(centerId: string, learnerCode: string, displayName: string) {
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { centerId, role: "STUDENT", active: true },
        select: { id: true },
      });
      const learner = await tx.learnerProfile.create({
        data: {
          userId: user.id,
          centerId,
          learnerCode,
          displayName,
          ageBand: "AGE_12_14",
          pinHash: "offering-test-not-a-pin",
        },
        select: { id: true },
      });
      return { userId: user.id, learnerId: learner.id };
    });
  }

  it("keeps teaching access on the assigned offering", async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const center = await prisma.center.create({
      data: { name: "Offering test", code: `OF${suffix}`, timezone: "UTC" },
      select: { id: true },
    });
    ids.centerId = center.id;
    const other = await prisma.center.create({
      data: { name: "Other offering centre", code: `OX${suffix}`, timezone: "UTC" },
      select: { id: true },
    });
    ids.otherCenterId = other.id;

    ids.teacherA = await person(center.id, "TEACHER", `a-${suffix}@offering.test`);
    ids.teacherB = await person(center.id, "TEACHER", `b-${suffix}@offering.test`);
    ids.teacherEnded = await person(center.id, "TEACHER", `ended-${suffix}@offering.test`);
    ids.teacherClosed = await person(center.id, "TEACHER", `closed-${suffix}@offering.test`);
    ids.teacherNone = await person(center.id, "TEACHER", `none-${suffix}@offering.test`);
    ids.director = await person(center.id, "CENTER_DIRECTOR", `director-${suffix}@offering.test`);
    ids.otherDirector = await person(other.id, "CENTER_DIRECTOR", `other-${suffix}@offering.test`);
    ids.admin = await person(center.id, "ADMIN", `admin-${suffix}@offering.test`);
    const learner = await learnerAccount(center.id, `OF${suffix}`, "Offering learner");
    const otherLearner = await learnerAccount(center.id, `OX${suffix}`, "Other learner");
    ids.learner = learner.learnerId;
    ids.otherLearner = otherLearner.learnerId;
    const learnerUser = learner.userId;
    const otherLearnerUser = otherLearner.userId;

    const math = await prisma.course.create({
      data: { centerId: center.id, title: "Offering mathematics", code: `M${suffix.slice(0, 6).toUpperCase()}`, academicYear: 2026, semester: "SEMESTER_1" },
      select: { id: true },
    });
    const english = await prisma.course.create({
      data: { centerId: center.id, title: "Offering english", code: `E${suffix.slice(0, 6).toUpperCase()}`, academicYear: 2026, semester: "SEMESTER_1" },
      select: { id: true },
    });
    ids.mathId = math.id;
    ids.englishId = english.id;
    const section = await prisma.section.create({
      data: { courseId: math.id, name: "Shared group" },
      select: { id: true },
    });
    ids.sectionId = section.id;
    const mathOffering = await prisma.courseOffering.findFirstOrThrow({
      where: { sectionId: section.id, courseId: math.id },
      select: { id: true },
    });
    ids.mathOfferingId = mathOffering.id;
    const englishOffering = await prisma.courseOffering.create({
      data: { sectionId: section.id, courseId: english.id, active: true, legacySectionId: null },
      select: { id: true },
    });
    ids.englishOfferingId = englishOffering.id;
    const single = await prisma.section.create({
      data: { courseId: math.id, name: "Single subject group" },
      select: { id: true },
    });
    ids.singleSectionId = single.id;
    const singleOffering = await prisma.courseOffering.findFirstOrThrow({
      where: { sectionId: single.id },
      select: { id: true },
    });
    ids.singleOfferingId = singleOffering.id;

    await prisma.offeringTeacher.createMany({
      data: [
        { offeringId: mathOffering.id, teacherId: ids.teacherA, startsOn: openStart, endsOn: null, accessClosed: false },
        { offeringId: singleOffering.id, teacherId: ids.teacherA, startsOn: openStart, endsOn: null, accessClosed: false },
        { offeringId: englishOffering.id, teacherId: ids.teacherB, startsOn: openStart, endsOn: null, accessClosed: false },
        { offeringId: mathOffering.id, teacherId: ids.teacherEnded, startsOn: openStart, endsOn: endedOn, accessClosed: false },
        { offeringId: englishOffering.id, teacherId: ids.teacherClosed, startsOn: openStart, endsOn: null, accessClosed: true },
      ],
    });
    await prisma.enrollment.createMany({
      data: [
        { sectionId: section.id, learnerId: learner.learnerId, status: "ACTIVE", enrolledOn: openStart },
        { sectionId: single.id, learnerId: otherLearner.learnerId, status: "ACTIVE", enrolledOn: openStart },
      ],
    });

    const courseWide = await prisma.resource.create({
      data: {
        courseId: math.id,
        sectionId: null,
        offeringId: null,
        createdById: ids.director,
        title: "Shared mathematics sheet",
        resourceType: "TEXT",
        bodyText: "Count the objects.",
      },
      select: { id: true },
    });
    const mathResource = await prisma.resource.create({
      data: {
        courseId: math.id,
        sectionId: section.id,
        offeringId: mathOffering.id,
        createdById: ids.director,
        title: "Mathematics practice",
        resourceType: "TEXT",
        bodyText: "Practice addition.",
      },
      select: { id: true },
    });
    const englishAssignment = await prisma.assignment.create({
      data: {
        sectionId: section.id,
        offeringId: englishOffering.id,
        title: "English task",
        kind: "PAPER",
        maxPoints: "10.00",
        createdById: ids.teacherB,
      },
      select: { id: true },
    });
    ids.courseWideId = courseWide.id;
    ids.mathResourceId = mathResource.id;
    ids.englishAssignmentId = englishAssignment.id;

    ids.deviceId = crypto.randomUUID();
    await prisma.device.create({
      data: { id: ids.deviceId, centerId: center.id, label: "Offering phone", registeredById: ids.teacherA },
    });
    const note = await prisma.progressNote.create({
      data: {
        learnerId: learner.learnerId,
        sectionId: section.id,
        offeringId: mathOffering.id,
        authorId: ids.teacherA,
        body: "Private mathematics note",
        skillGaps: [],
        deviceId: ids.deviceId,
        versionVector: { [ids.deviceId]: 1 },
        deviceRecordedAt: now,
        syncedAt: now,
        createdOffline: false,
      },
      select: { id: true },
    });
    ids.noteId = note.id;

    const teacherA = await loadActor(ids.teacherA, now);
    const teacherB = await loadActor(ids.teacherB, now);
    const ended = await loadActor(ids.teacherEnded, now);
    const closed = await loadActor(ids.teacherClosed, now);
    const unassigned = await loadActor(ids.teacherNone, now);
    const director = await loadActor(ids.director, now);
    const otherDirector = await loadActor(ids.otherDirector, now);
    const admin = await loadActor(ids.admin, now);
    const learnerActor = await loadActor(learnerUser, now);
    const otherLearnerActor = await loadActor(otherLearnerUser, now);
    if (!teacherA || !teacherB || !ended || !closed || !unassigned || !director || !otherDirector || !admin || !learnerActor || !otherLearnerActor) {
      throw new Error("missing offering actor");
    }

    expect(teacherA.assignedOfferingIds).toEqual(expect.arrayContaining([mathOffering.id, singleOffering.id]));
    expect(teacherA.assignedOfferingIds).not.toContain(englishOffering.id);
    expect(ended.assignedOfferingIds).not.toContain(mathOffering.id);
    expect(closed.assignedOfferingIds).not.toContain(englishOffering.id);
    expect(unassigned.assignedOfferingIds).toEqual([]);

    const mathForA = await authorizeOffering(teacherA, { offeringId: mathOffering.id, sectionId: section.id, courseId: math.id }, "teach");
    const englishForA = await authorizeOffering(teacherA, { offeringId: englishOffering.id, sectionId: section.id, courseId: english.id }, "teach");
    expect(mathForA.ok).toBe(true);
    expect(englishForA.ok).toBe(false);
    expect((await authorizeOffering(ended, { offeringId: mathOffering.id }, "teach")).ok).toBe(false);
    expect((await authorizeOffering(closed, { offeringId: englishOffering.id }, "attend")).ok).toBe(false);
    expect((await authorizeOffering(unassigned, { offeringId: mathOffering.id }, "teach")).ok).toBe(false);
    expect((await authorizeOffering(otherDirector, { offeringId: mathOffering.id }, "attend")).ok).toBe(false);
    expect((await authorizeOffering(director, { offeringId: englishOffering.id }, "structure")).ok).toBe(true);
    expect((await authorizeOffering(admin, { offeringId: mathOffering.id }, "note")).ok).toBe(false);
    expect((await authorizeOffering(admin, { offeringId: mathOffering.id }, "teach")).ok).toBe(false);
    expect((await authorizeOffering(admin, { offeringId: mathOffering.id }, "structure")).ok).toBe(true);
    expect(await readProgressNote(admin, note.id)).toBeNull();
    expect((await readProgressNote(teacherB, note.id))?.body).toBeUndefined();
    expect((await readProgressNote(teacherA, note.id))?.body).toBe("Private mathematics note");

    expect((await authorizeOffering(learnerActor, { offeringId: mathOffering.id }, "learn")).ok).toBe(true);
    expect((await authorizeOffering(learnerActor, { offeringId: englishOffering.id }, "learn")).ok).toBe(true);
    expect((await authorizeOffering(learnerActor, { offeringId: singleOffering.id }, "learn")).ok).toBe(false);
    expect((await authorizeOffering(otherLearnerActor, { offeringId: mathOffering.id }, "learn")).ok).toBe(false);

    const forged = await authorizeOffering(teacherA, { offeringId: mathOffering.id, sectionId: single.id, courseId: math.id }, "teach");
    const forgedCourse = await authorizeOffering(teacherA, { offeringId: mathOffering.id, sectionId: section.id, courseId: english.id }, "teach");
    expect(forged.ok).toBe(false);
    expect(forgedCourse.ok).toBe(false);

    const mathCourse = await readCourse(teacherA, math.id);
    expect(mathCourse?.resources.map((resource) => resource.title).sort()).toEqual([
      "Mathematics practice",
      "Shared mathematics sheet",
    ]);
    const mathForB = await readCourse(teacherB, math.id);
    expect(mathForB?.resources.map((resource) => resource.title) ?? []).not.toContain("Mathematics practice");
    expect(mathForB?.resources.map((resource) => resource.title) ?? []).not.toContain("Shared mathematics sheet");
    const bookA = await loadSectionGradebook(teacherA, section.id);
    const bookB = await loadSectionGradebook(teacherB, section.id);
    expect(bookA?.assignments.map((assignment) => assignment.title) ?? []).not.toContain("English task");
    expect(bookB?.assignments.map((assignment) => assignment.title)).toEqual(["English task"]);
    const restricted = await createResource(director, {
      courseId: math.id,
      sectionId: section.id,
      title: "Do not guess a subject",
      resourceType: "TEXT",
      bodyText: "This should be refused.",
    });
    expect(restricted.ok).toBe(false);
    if (!restricted.ok) expect(restricted.message).toBe(AMBIGUOUS_OFFERING);

    const ambiguous = await createAssignment(teacherA, {
      sectionId: section.id,
      title: "Do not guess",
      kind: "PAPER",
      maxPoints: "10",
    });
    expect(ambiguous.ok).toBe(false);
    if (!ambiguous.ok) expect(ambiguous.message).toBe(AMBIGUOUS_OFFERING);

    const singleSave = await createAssignment(teacherA, {
      sectionId: single.id,
      title: "Single subject task",
      kind: "PAPER",
      maxPoints: "10",
    });
    expect(singleSave.ok).toBe(true);

    const teacherCreate = await createCourse(teacherA, {
      title: "Teachers cannot add this",
      code: `T${suffix.slice(0, 6).toUpperCase()}`,
      academicYear: 2026,
      semester: "SEMESTER_1",
    });
    expect(teacherCreate.ok).toBe(false);

    const englishNote = await prisma.progressNote.create({
      data: {
        learnerId: learner.learnerId,
        sectionId: section.id,
        offeringId: englishOffering.id,
        authorId: ids.teacherB,
        body: "Private english note",
        skillGaps: [],
        deviceId: ids.deviceId,
        versionVector: { [ids.deviceId]: 1 },
        deviceRecordedAt: now,
        syncedAt: now,
        createdOffline: false,
      },
      select: { id: true },
    });
    const viewEnvelope = (clientEventId: string, targetNoteId: string) => ({
      version: 1,
      localDeviceId: ids.deviceId,
      events: [{ clientEventId, noteId: targetNoteId, deviceReportedAt: "2026-06-15T12:00:00.000Z" }],
    });
    const deniedView = await acceptNoteViewBatch(teacherA, viewEnvelope("view-english-1", englishNote.id));
    const allowedView = await acceptNoteViewBatch(teacherA, viewEnvelope("view-math-own-1", note.id));
    expect(deniedView.status).toBe(200);
    expect(JSON.stringify(deniedView.body)).not.toContain("Private english note");
    expect(JSON.stringify(deniedView.body)).toContain("forbidden");
    expect(JSON.stringify(allowedView.body)).not.toContain("Private mathematics note");
    expect(JSON.stringify(allowedView.body)).toContain("accepted");
  });

  it("closes retired subjects, future assignments, and withdrawn enrolments", async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const center = await prisma.center.create({
      data: { name: "Offering edge", code: `OE${suffix}`, timezone: "UTC" },
      select: { id: true },
    });
    const teacherId = await person(center.id, "TEACHER", `edge-${suffix}@offering.test`);
    const futureId = await person(center.id, "TEACHER", `future-${suffix}@offering.test`);
    const directorId = await person(center.id, "CENTER_DIRECTOR", `edge-director-${suffix}@offering.test`);
    const activeLearner = await learnerAccount(center.id, `EA${suffix}`, "Active learner");
    const otherLearner = await learnerAccount(center.id, `EB${suffix}`, "Other section learner");
    const withdrawnLearner = await learnerAccount(center.id, `EW${suffix}`, "Withdrawn learner");
    const math = await prisma.course.create({
      data: { centerId: center.id, title: "Edge mathematics", code: `EM${suffix.slice(0, 6).toUpperCase()}`, academicYear: 2026, semester: "SEMESTER_1" },
      select: { id: true },
    });
    const english = await prisma.course.create({
      data: { centerId: center.id, title: "Edge english", code: `EE${suffix.slice(0, 6).toUpperCase()}`, academicYear: 2026, semester: "SEMESTER_1" },
      select: { id: true },
    });
    const shared = await prisma.section.create({
      data: { courseId: math.id, name: "Edge shared" },
      select: { id: true },
    });
    const mathOffering = await prisma.courseOffering.findFirstOrThrow({
      where: { sectionId: shared.id, courseId: math.id },
      select: { id: true },
    });
    await prisma.courseOffering.create({
      data: { sectionId: shared.id, courseId: english.id, active: true, legacySectionId: null },
    });
    const single = await prisma.section.create({
      data: { courseId: math.id, name: "Edge single" },
      select: { id: true },
    });
    const singleOffering = await prisma.courseOffering.findFirstOrThrow({
      where: { sectionId: single.id },
      select: { id: true },
    });
    await prisma.offeringTeacher.createMany({
      data: [
        { offeringId: mathOffering.id, teacherId, startsOn: openStart, endsOn: null, accessClosed: false },
        { offeringId: mathOffering.id, teacherId: futureId, startsOn: new Date("2026-07-01T00:00:00.000Z"), endsOn: null, accessClosed: false },
      ],
    });
    await prisma.enrollment.createMany({
      data: [
        { sectionId: shared.id, learnerId: activeLearner.learnerId, status: "ACTIVE", enrolledOn: openStart },
        { sectionId: single.id, learnerId: otherLearner.learnerId, status: "ACTIVE", enrolledOn: openStart },
        { sectionId: shared.id, learnerId: withdrawnLearner.learnerId, status: "WITHDRAWN", enrolledOn: openStart, withdrawnOn: new Date("2026-03-01T00:00:00.000Z") },
      ],
    });
    const deviceId = crypto.randomUUID();
    await prisma.device.create({
      data: { id: deviceId, centerId: center.id, label: "Edge phone", registeredById: teacherId },
    });
    const assignment = await prisma.assignment.create({
      data: {
        sectionId: shared.id,
        offeringId: mathOffering.id,
        title: "Edge photo",
        kind: "DIGITAL",
        maxPoints: "10.00",
        createdById: teacherId,
      },
      select: { id: true },
    });
    const otherAssignment = await prisma.assignment.create({
      data: {
        sectionId: single.id,
        offeringId: singleOffering.id,
        title: "Other photo",
        kind: "DIGITAL",
        maxPoints: "10.00",
        createdById: teacherId,
      },
      select: { id: true },
    });
    const submissionId = crypto.randomUUID();
    const otherSubmissionId = crypto.randomUUID();
    await prisma.submission.createMany({
      data: [
        storedSubmission(submissionId, assignment.id, activeLearner, deviceId, suffix),
        storedSubmission(otherSubmissionId, otherAssignment.id, otherLearner, deviceId, `${suffix}-b`),
      ],
    });

    const teacher = await loadActor(teacherId, now);
    const future = await loadActor(futureId, now);
    const director = await loadActor(directorId, now);
    const learner = await loadActor(activeLearner.userId, now);
    const withdrawn = await loadActor(withdrawnLearner.userId, now);
    if (!teacher || !future || !director || !learner || !withdrawn) throw new Error("missing edge actor");

    expect(future.assignedOfferingIds).not.toContain(mathOffering.id);
    expect((await authorizeOffering(future, { offeringId: mathOffering.id }, "teach")).ok).toBe(false);
    expect(withdrawn.enrolledSectionIds).not.toContain(shared.id);
    expect(withdrawn.enrolledOfferingIds).not.toContain(mathOffering.id);
    expect((await authorizeOffering(withdrawn, { offeringId: mathOffering.id }, "learn")).ok).toBe(false);
    expect((await authorizeOffering(learner, { offeringId: mathOffering.id }, "learn")).ok).toBe(true);

    const deps = downloadDeps(now);
    const own = await downloadSubmission(learner, submissionId, deps);
    const other = await downloadSubmission(learner, otherSubmissionId, deps);
    expect(own.status).toBe(200);
    expect(JSON.stringify(own.body)).not.toContain(`submissions/${submissionId}`);
    expect(other.status).toBe(404);

    const storage = countingStorage();
    const fileDeps = {
      db: prismaCourseFileDb(prisma),
      storage: storage.adapter,
      now,
      secret: "test-only-session-secret-must-be-32",
    };
    const file = { resourceType: "PDF", byteSize: 32, checksumSha256: "ab".repeat(32) };
    const courseWide = await beginCourseUpload(teacher, { courseId: math.id, title: "Whole edge sheet", ...file }, fileDeps);
    const sectionFile = await beginCourseUpload(
      teacher,
      { courseId: math.id, sectionId: shared.id, title: "Shared edge sheet", ...file },
      fileDeps,
    );
    expect(courseWide.status).toBe(200);
    expect(sectionFile.status).toBe(404);
    expect(sectionFile.body.uploadUrl).toBeUndefined();
    expect(storage.puts).toBe(1);

    await prisma.courseOffering.update({ where: { id: singleOffering.id }, data: { active: false } });
    const retiredLearner = await loadActor(otherLearner.userId, now);
    if (!retiredLearner) throw new Error("missing retired learner");
    expect(retiredLearner.enrolledOfferingIds).not.toContain(singleOffering.id);
    expect((await authorizeOffering(retiredLearner, { offeringId: singleOffering.id }, "learn")).ok).toBe(false);
    const staleLearner = { ...retiredLearner, enrolledOfferingIds: [singleOffering.id] };
    expect((await downloadSubmission(staleLearner, otherSubmissionId, deps)).status).toBe(404);

    const session = await createTimetableSession(director, single.id, {
      title: "Retired class",
      weekday: "MONDAY",
      startTime: "09:00",
      endTime: "10:00",
      weekOf: "2026-06-15",
      deliveryMode: "IN_PERSON",
    });
    expect(session.ok).toBe(false);
    if (!session.ok) expect(session.message).toBe(OFFERING_INACTIVE);
    const restricted = await createResource(director, {
      courseId: math.id,
      sectionId: single.id,
      title: "Retired sheet",
      resourceType: "TEXT",
      bodyText: "This subject is retired.",
    });
    expect(restricted.ok).toBe(false);
    if (!restricted.ok) expect(restricted.message).toBe(OFFERING_INACTIVE);
    const courseWideText = await createResource(director, {
      courseId: math.id,
      title: "Catalogue sheet",
      resourceType: "TEXT",
      bodyText: "This sheet belongs to the course.",
    });
    expect(courseWideText.ok).toBe(true);
  });
});

function storedSubmission(
  id: string,
  assignmentId: string,
  learner: { userId: string; learnerId: string },
  deviceId: string,
  suffix: string,
) {
  return {
    id,
    clientSubmissionId: `edge-${suffix}`,
    assignmentId,
    learnerId: learner.learnerId,
    submittedById: learner.userId,
    uploadState: "STORED" as const,
    byteSize: 4,
    mimeType: "image/jpeg",
    checksumSha256: "ab".repeat(32),
    storageKey: `submissions/${id}`,
    deviceId,
    createdOffline: false,
    queuedAt: now,
    receivedAt: now,
  };
}

function countingStorage() {
  const state = { puts: 0 };
  const adapter: StorageAdapter = {
    async presignPut() {
      state.puts += 1;
      return { url: "https://storage.test/put", expiresAt: "2099-01-01T00:00:00.000Z" };
    },
    async presignGet() {
      return { url: "https://storage.test/get", expiresAt: "2099-01-01T00:00:00.000Z" };
    },
    async head() {
      return null;
    },
    async open() {
      return null;
    },
    async delete() {},
  };
  return { adapter, get puts() { return state.puts; } };
}

function downloadDeps(at: Date) {
  return {
    db: prismaSubmissionDb(prisma),
    storage: countingStorage().adapter,
    now: at,
    registerDevice: async () => ({ ok: true as const, deviceId: crypto.randomUUID() }),
  };
}
