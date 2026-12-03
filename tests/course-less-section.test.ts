import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadActor } from "../lib/auth/load-actor";
import { AMBIGUOUS_OFFERING, MISSING_OFFERING } from "../lib/auth/offering-access";
import { readCourse, readLearnerSection, readResourceObject, listLearnerSections } from "../lib/data/courses";
import { assignTeacherToUnstaffedSection, listUnstaffedSections, listReassignmentChoices, readHandoffReport, reassignSectionTeacher } from "../lib/data/handoff";
import { listLearnerHomework } from "../lib/data/learner-homework";
import { readPrivateFile } from "../lib/data/records";
import { listLearnerWeek, listTodayClasses } from "../lib/data/timetable";
import { loadExportFacts } from "../lib/export/load";
import { prisma } from "../lib/db";
import { assertConnectedTestDatabase } from "../lib/test-db/connect";

const now = new Date("2026-06-15T09:30:00.000Z");

describe("course-less learner groups stay visible", () => {
  const ids = {
    centerA: "",
    centerB: "",
    director: "",
    admin: "",
    teacher: "",
    teacherTwo: "",
    learnerId: "",
    learnerUser: "",
    english: "",
    maths: "",
    otherCourse: "",
    emptyGroup: "",
    oneGroup: "",
    twoGroup: "",
    otherGroup: "",
    legacyGroup: "",
    englishOffering: "",
    mathsOffering: "",
    otherOffering: "",
    englishSession: "",
    mathsSession: "",
    otherSession: "",
    englishTask: "",
    mathsTask: "",
    catalogueText: "",
    sectionText: "",
    sectionFile: "",
  };

  async function removeCenter(centerId: string) {
    const inSection = { section: { centerId } };
    await prisma.transitionProfileNote.deleteMany({ where: { transitionProfile: { handoffReport: inSection } } });
    await prisma.transitionProfile.deleteMany({ where: { handoffReport: inSection } });
    await prisma.handoffReport.deleteMany({ where: inSection });
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.allow_demo_reset', 'on', true)`;
      await tx.attendanceRecord.deleteMany({ where: { session: inSection } });
      await tx.gradeEntryVersion.deleteMany({ where: { gradeEntry: { assignment: inSection } } });
      await tx.auditLog.deleteMany({ where: { centerId } });
    });
    await prisma.gradeEntry.deleteMany({ where: { assignment: { OR: [inSection, { createdBy: { centerId } }] } } });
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
      where: { name: { in: ["Course-less centre", "Course-less other"] } },
      select: { id: true },
    });
    for (const center of leftover) await removeCenter(center.id);
    const suffix = crypto.randomUUID().slice(0, 8);
    const centerA = await prisma.center.create({
      data: { name: "Course-less centre", code: `CL${suffix}`, timezone: "UTC" },
      select: { id: true },
    });
    const centerB = await prisma.center.create({
      data: { name: "Course-less other", code: `CO${suffix}`, timezone: "UTC" },
      select: { id: true },
    });
    ids.centerA = centerA.id;
    ids.centerB = centerB.id;

    async function staff(centerId: string, role: "TEACHER" | "CENTER_DIRECTOR" | "ADMIN", email: string) {
      const user = await prisma.user.create({
        data: { centerId, role, email, passwordHash: "course-less-not-a-password", displayName: email, active: true },
        select: { id: true },
      });
      return user.id;
    }
    ids.director = await staff(centerA.id, "CENTER_DIRECTOR", `director-${suffix}@courseless.test`);
    ids.admin = await staff(centerA.id, "ADMIN", `admin-${suffix}@courseless.test`);
    ids.teacher = await staff(centerA.id, "TEACHER", `teacher-${suffix}@courseless.test`);
    ids.teacherTwo = await staff(centerA.id, "TEACHER", `teacher-two-${suffix}@courseless.test`);
    const learner = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { centerId: centerA.id, role: "STUDENT", active: true },
        select: { id: true },
      });
      const profile = await tx.learnerProfile.create({
        data: {
          userId: user.id,
          centerId: centerA.id,
          learnerCode: `CL${suffix}`,
          displayName: "Course Less Learner",
          ageBand: "AGE_12_14",
          pinHash: "course-less-not-a-pin",
        },
        select: { id: true },
      });
      return { userId: user.id, learnerId: profile.id };
    });
    ids.learnerUser = learner.userId;
    ids.learnerId = learner.learnerId;
    const deviceId = crypto.randomUUID();
    await prisma.device.create({
      data: { id: deviceId, centerId: centerA.id, label: "Course-less phone", registeredById: ids.teacher },
    });

    async function course(centerId: string, title: string, code: string) {
      const row = await prisma.course.create({
        data: { centerId, title, code, academicYear: 2026, semester: "SEMESTER_1" },
        select: { id: true },
      });
      return row.id;
    }
    ids.english = await course(centerA.id, "Centre English", "ENG-CL");
    ids.maths = await course(centerA.id, "Centre Maths", "NUM-CL");
    ids.otherCourse = await course(centerB.id, "Other Centre Subject", "OTH-CL");

    async function group(centerId: string, name: string, courseId: string | null) {
      const row = await prisma.section.create({
        data: { centerId, name, courseId },
        select: { id: true, courseId: true },
      });
      return row;
    }
    const empty = await group(centerA.id, "Empty Group", null);
    const one = await group(centerA.id, "One Subject Group", null);
    const two = await group(centerA.id, "Two Subject Group", null);
    const other = await group(centerB.id, "Other Centre Group", null);
    const legacy = await group(centerA.id, "Legacy Group", ids.english);
    ids.emptyGroup = empty.id;
    ids.oneGroup = one.id;
    ids.twoGroup = two.id;
    ids.otherGroup = other.id;
    ids.legacyGroup = legacy.id;
    expect(empty.courseId).toBeNull();
    expect(one.courseId).toBeNull();

    const englishOffering = await prisma.courseOffering.create({
      data: { sectionId: one.id, courseId: ids.english, active: true },
      select: { id: true },
    });
    ids.englishOffering = englishOffering.id;
    const started = new Date("2026-06-01T00:00:00.000Z");
    await prisma.sectionTeacher.create({
      data: { sectionId: one.id, teacherId: ids.teacher, startsOn: started, endsOn: null },
    });
    const morning = await prisma.classSession.create({
      data: {
        sectionId: one.id,
        title: "English class",
        startsAt: new Date("2026-06-15T09:00:00.000Z"),
        endsAt: new Date("2026-06-15T10:00:00.000Z"),
        deliveryMode: "IN_PERSON",
      },
      select: { id: true, offeringId: true },
    });
    ids.englishSession = morning.id;
    expect(morning.offeringId).toBe(englishOffering.id);

    const mathsOffering = await prisma.courseOffering.create({
      data: { sectionId: one.id, courseId: ids.maths, active: true },
      select: { id: true },
    });
    ids.mathsOffering = mathsOffering.id;
    const later = await prisma.classSession.create({
      data: {
        sectionId: one.id,
        offeringId: mathsOffering.id,
        title: "Maths class",
        startsAt: new Date("2026-06-15T11:00:00.000Z"),
        endsAt: new Date("2026-06-15T12:00:00.000Z"),
        deliveryMode: "IN_PERSON",
      },
      select: { id: true, offeringId: true },
    });
    ids.mathsSession = later.id;
    expect(later.offeringId).toBe(mathsOffering.id);

    const otherOffering = await prisma.courseOffering.create({
      data: { sectionId: other.id, courseId: ids.otherCourse, active: true },
      select: { id: true },
    });
    ids.otherOffering = otherOffering.id;
    const elsewhere = await prisma.classSession.create({
      data: {
        sectionId: other.id,
        title: "Other centre class",
        startsAt: new Date("2026-06-15T09:00:00.000Z"),
        endsAt: new Date("2026-06-15T10:00:00.000Z"),
        deliveryMode: "IN_PERSON",
      },
      select: { id: true },
    });
    ids.otherSession = elsewhere.id;

    const englishTask = await prisma.assignment.create({
      data: {
        sectionId: one.id,
        offeringId: englishOffering.id,
        title: "English homework",
        kind: "DIGITAL",
        dueAt: new Date("2026-06-01T12:00:00.000Z"),
        maxPoints: "10.00",
        createdById: ids.teacher,
      },
      select: { id: true },
    });
    const mathsTask = await prisma.assignment.create({
      data: {
        sectionId: one.id,
        offeringId: mathsOffering.id,
        title: "Maths homework",
        kind: "DIGITAL",
        dueAt: new Date("2026-06-02T12:00:00.000Z"),
        maxPoints: "10.00",
        createdById: ids.teacher,
      },
      select: { id: true },
    });
    ids.englishTask = englishTask.id;
    ids.mathsTask = mathsTask.id;
    await prisma.assignment.create({
      data: {
        sectionId: other.id,
        offeringId: otherOffering.id,
        title: "Other centre homework",
        kind: "DIGITAL",
        dueAt: new Date("2026-06-01T12:00:00.000Z"),
        maxPoints: "10.00",
        createdById: ids.teacher,
      },
    });

    await prisma.enrollment.create({
      data: {
        sectionId: one.id,
        learnerId: learner.learnerId,
        status: "ACTIVE",
        enrolledOn: new Date("2026-06-01T00:00:00.000Z"),
      },
    });
    await prisma.enrollment.create({
      data: {
        sectionId: empty.id,
        learnerId: learner.learnerId,
        status: "ACTIVE",
        enrolledOn: new Date("2026-06-01T00:00:00.000Z"),
      },
    });
    await prisma.attendanceRecord.create({
      data: {
        clientEventId: `course-less-${suffix}`,
        learnerId: learner.learnerId,
        sessionId: morning.id,
        status: "PRESENT",
        deviceId,
        recordedById: ids.teacher,
        recordedAt: now,
        syncedAt: now,
        createdOffline: false,
      },
    });
    await prisma.gradeEntry.create({
      data: {
        assignmentId: englishTask.id,
        learnerId: learner.learnerId,
        points: "8.00",
        academicNote: "private family note",
        recordedById: ids.teacher,
        deviceId,
        versionVector: { [deviceId]: 1 },
        deviceRecordedAt: now,
        syncedAt: now,
        createdOffline: false,
      },
    });

    await prisma.courseOffering.create({ data: { sectionId: two.id, courseId: ids.english, active: true } });
    await prisma.sectionTeacher.create({
      data: { sectionId: two.id, teacherId: ids.teacher, startsOn: started, endsOn: null },
    });
    await prisma.courseOffering.create({ data: { sectionId: two.id, courseId: ids.maths, active: true } });

    const catalogue = await prisma.resource.create({
      data: {
        courseId: ids.english,
        createdById: ids.director,
        title: "Catalogue reading",
        resourceType: "TEXT",
        bodyText: "Catalogue reading list",
      },
      select: { id: true },
    });
    const sectionText = await prisma.resource.create({
      data: {
        courseId: ids.english,
        sectionId: legacy.id,
        createdById: ids.director,
        title: "Group reading",
        resourceType: "TEXT",
        bodyText: "Group only reading",
      },
      select: { id: true },
    });
    const sectionFile = await prisma.resource.create({
      data: {
        courseId: ids.english,
        sectionId: legacy.id,
        createdById: ids.director,
        title: "Group file",
        resourceType: "PDF",
        storageKey: `private/course-less/${suffix}.pdf`,
        mimeType: "application/pdf",
        byteSize: 12,
        checksumSha256: "abc123",
      },
      select: { id: true },
    });
    ids.catalogueText = catalogue.id;
    ids.sectionText = sectionText.id;
    ids.sectionFile = sectionFile.id;
  });

  afterAll(async () => {
    await assertConnectedTestDatabase();
    if (ids.centerA) await removeCenter(ids.centerA);
    if (ids.centerB) await removeCenter(ids.centerB);
    await prisma.$disconnect();
  });

  async function actor(userId: string) {
    const loaded = await loadActor(userId, now);
    if (!loaded) throw new Error("missing actor");
    return loaded;
  }

  it("shows an enrolled course-less group, including one with no subject yet", async () => {
    const learner = await actor(ids.learnerUser);
    const listed = await listLearnerSections(learner);
    const names = listed.map((section) => section.name).sort();
    expect(names).toEqual(["Empty Group", "One Subject Group"]);
    const empty = listed.find((section) => section.id === ids.emptyGroup);
    const one = listed.find((section) => section.id === ids.oneGroup);
    expect(empty?.courseTitle).toBe("No subject linked yet");
    expect(empty?.activeOfferings).toEqual([]);
    expect(one?.activeOfferings.map((offering) => offering.courseTitle).sort()).toEqual(["Centre English", "Centre Maths"]);
    expect(one?.activeOfferings.every((offering) => offering.id === ids.englishOffering || offering.id === ids.mathsOffering)).toBe(true);

    const emptyPage = await readLearnerSection(learner, ids.emptyGroup);
    expect(emptyPage?.activeOfferings).toEqual([]);
    expect(emptyPage?.courseTitle).toBe("No subject linked yet");
    const onePage = await readLearnerSection(learner, ids.oneGroup);
    expect(onePage?.activeOfferings.map((offering) => offering.id).sort()).toEqual([ids.englishOffering, ids.mathsOffering].sort());
    expect(await readLearnerSection(learner, ids.otherGroup)).toBeNull();
    expect(await readLearnerSection(learner, ids.twoGroup)).toBeNull();
  });

  it("shows today's classes and the week through each class offering", async () => {
    const learner = await actor(ids.learnerUser);
    const today = await listTodayClasses(learner, now);
    expect(today.ok).toBe(true);
    if (!today.ok) return;
    expect(today.classes.map((item) => item.courseTitle).sort()).toEqual(["Centre English", "Centre Maths"]);
    expect(today.classes.every((item) => item.sectionId === ids.oneGroup)).toBe(true);
    expect(today.classes.some((item) => item.id === ids.otherSession)).toBe(false);

    const week = await listLearnerWeek(learner, "2026-06-15", now);
    expect(week.ok).toBe(true);
    if (!week.ok) return;
    expect(week.sessions.map((item) => item.courseName).sort()).toEqual(["Centre English", "Centre Maths"]);
    expect(week.sessions.some((item) => item.id === ids.otherSession)).toBe(false);
  });

  it("shows homework for each offering of the enrolled group", async () => {
    const learner = await actor(ids.learnerUser);
    const homework = await listLearnerHomework(learner);
    expect(homework?.map((item) => [item.title, item.courseTitle]).sort()).toEqual([
      ["English homework", "Centre English"],
      ["Maths homework", "Centre Maths"],
    ]);
    expect(homework?.some((item) => item.title === "Other centre homework")).toBe(false);
  });

  it("keeps course-less meetings and marks in the centre export without private text", async () => {
    const loaded = await prisma.$transaction((tx) =>
      loadExportFacts(tx, { centerId: ids.centerA, timeZone: "UTC", genderEnabled: false, now: new Date("2026-06-15T12:00:00.000Z") }),
    );
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const sessionKeys = loaded.facts.classes.map((row) => row.sessionKey);
    expect(sessionKeys).toContain(ids.englishSession);
    expect(sessionKeys).toContain(ids.mathsSession);
    expect(sessionKeys).not.toContain(ids.otherSession);
    expect(loaded.facts.classes.filter((row) => row.sessionKey === ids.englishSession).every((row) => row.sectionKey === ids.oneGroup)).toBe(true);
    const taskKeys = loaded.facts.tasks.map((row) => row.taskKey);
    expect(taskKeys).toContain(ids.englishTask);
    expect(taskKeys).toContain(ids.mathsTask);
    expect(loaded.facts.tasks.find((row) => row.taskKey === ids.englishTask)?.settledGrade).toBe(true);
    const packed = JSON.stringify(loaded.facts);
    expect(packed).not.toContain("Course Less Learner");
    expect(packed).not.toContain("private family note");
  });

  it("lists a course-less group for staffing and refuses a handoff that would guess the subject", async () => {
    const director = await actor(ids.director);
    const unstaffed = await listUnstaffedSections(director);
    expect(unstaffed?.sections.some((section) => section.sectionId === ids.emptyGroup)).toBe(false);
    expect(unstaffed?.sections.some((section) => section.sectionId === ids.otherGroup)).toBe(false);
    const maths = unstaffed?.sections.find((section) => section.id === ids.mathsOffering);
    expect(maths?.courseTitle).toBe("Centre Maths");
    expect(maths?.sectionName).toBe("One Subject Group");

    const choices = await listReassignmentChoices(director);
    const one = choices?.sections.find((section) => section.id === ids.englishOffering);
    expect(one?.courseTitle).toBe("Centre English");
    expect(choices?.sections.some((section) => section.id === ids.mathsOffering)).toBe(false);
    const moved = await reassignSectionTeacher(director, {
      sectionId: ids.twoGroup,
      outgoingTeacherId: ids.teacher,
      incomingTeacherId: ids.teacherTwo,
      now,
    });
    expect(moved.status).toBe("invalid");
    if (moved.status === "invalid") expect(moved.message).toBe(AMBIGUOUS_OFFERING);

    const saved = await reassignSectionTeacher(director, {
      sectionId: ids.emptyGroup,
      outgoingTeacherId: ids.teacher,
      incomingTeacherId: ids.teacherTwo,
      now,
    });
    expect(saved.status).toBe("invalid");
    if (saved.status === "invalid") expect(saved.message).toBe(MISSING_OFFERING);
    const refused = await assignTeacherToUnstaffedSection(director, {
      sectionId: ids.emptyGroup,
      teacherId: ids.teacher,
      now,
    });
    expect(refused.status).toBe("invalid");
    if (refused.status === "invalid") expect(refused.message).toBe(MISSING_OFFERING);
    expect(await prisma.sectionTeacher.count({ where: { sectionId: ids.emptyGroup } })).toBe(0);

    const packed = await reassignSectionTeacher(director, {
      sectionId: ids.oneGroup,
      outgoingTeacherId: ids.teacher,
      incomingTeacherId: ids.teacherTwo,
      now,
    });
    expect(packed.status).toBe("invalid");
    if (packed.status === "invalid") expect(packed.message).toBe(AMBIGUOUS_OFFERING);
  });

  it("prepares a handoff for one offering without a legacy course", async () => {
    const director = await actor(ids.director);
    const only = await prisma.section.create({
      data: { centerId: ids.centerA, name: "Single Offering Group", courseId: null },
      select: { id: true },
    });
    const offering = await prisma.courseOffering.create({
      data: { sectionId: only.id, courseId: ids.english, active: true },
      select: { id: true },
    });
    const assigned = await assignTeacherToUnstaffedSection(director, {
      sectionId: only.id,
      teacherId: ids.teacher,
      now,
    });
    expect(assigned.status).toBe("saved");
    const saved = await reassignSectionTeacher(director, {
      sectionId: only.id,
      outgoingTeacherId: ids.teacher,
      incomingTeacherId: ids.teacherTwo,
      now,
    });
    expect(saved.status).toBe("saved");
    if (saved.status !== "saved") return;
    const report = await prisma.handoffReport.findUniqueOrThrow({
      where: { id: saved.reportId },
      select: { courseTitleSnapshot: true, offeringId: true, sectionNameSnapshot: true },
    });
    expect(report.courseTitleSnapshot).toBe("Centre English");
    expect(report.offeringId).toBe(offering.id);
    expect(report.sectionNameSnapshot).toBe("Single Offering Group");
    const viewed = await readHandoffReport(director, saved.reportId, "view");
    expect(viewed?.courseTitle).toBe("Centre English");
    expect(viewed?.centerName).toBe("Course-less centre");
  });

  it("lets an administrator read course-wide text and not a section-restricted resource", async () => {
    const admin = await actor(ids.admin);
    const director = await actor(ids.director);
    const course = await readCourse(admin, ids.english);
    const bodies = course?.resources.map((resource) => resource.bodyText) ?? [];
    expect(bodies).toContain("Catalogue reading list");
    expect(bodies).not.toContain("Group only reading");
    expect(course?.resources.some((resource) => resource.id === ids.sectionText || resource.id === ids.sectionFile)).toBe(false);
    expect(await readResourceObject(admin, ids.sectionFile)).toBeNull();
    expect(await readPrivateFile(admin, ids.sectionFile)).toBeNull();
    expect(await readResourceObject(admin, ids.catalogueText)).toBeNull();

    const directorCourse = await readCourse(director, ids.english);
    expect(directorCourse?.resources.some((resource) => resource.bodyText === "Group only reading")).toBe(true);
    expect(directorCourse?.resources.some((resource) => resource.bodyText === "Catalogue reading list")).toBe(true);
  });
});
