import { readFileSync } from "fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadActor } from "../lib/auth/load-actor";
import { navigationFor } from "../lib/navigation";
import { listLearnerSections, readCourse, readLearnerSection, readResourceForDownload } from "../lib/data/courses";
import { readPrivateFile } from "../lib/data/records";
import { readAssignedOffering } from "../lib/data/teacher-offerings";
import { listLearnerHomework } from "../lib/data/learner-homework";
import { readLearnerOffering } from "../lib/data/learner-offerings";
import { prismaSubmissionDb } from "../lib/data/submission-db";
import { downloadSubmission } from "../lib/data/submissions";
import { listLearnerWeek, listTodayClasses } from "../lib/data/timetable";
import { prisma } from "../lib/db";
import { assertConnectedTestDatabase } from "../lib/test-db/connect";
import type { StorageAdapter } from "../lib/storage/types";

const now = new Date("2026-06-15T07:00:00.000Z");

describe("learner work follows the enrolled subject", () => {
  const ids = {
    center: "",
    teacher: "",
    learnerUser: "",
    learnerId: "",
    otherUser: "",
    otherLearner: "",
    withdrawnUser: "",
    english: "",
    maths: "",
    science: "",
    otherCourse: "",
    quietCourse: "",
    morning: "",
    otherGroup: "",
    emptyGroup: "",
    quietGroup: "",
    englishOffering: "",
    mathsOffering: "",
    scienceOffering: "",
    otherOffering: "",
    englishSession: "",
    mathsSession: "",
    cancelledSession: "",
    otherSession: "",
    quietSession: "",
    englishTask: "",
    mathsTask: "",
    paperTask: "",
    scienceTask: "",
    otherTask: "",
    ownSubmission: "",
    otherSubmission: "",
    scienceSubmission: "",
    wideText: "",
    englishText: "",
    mathsText: "",
  };

  async function removeCenter(centerId: string) {
    const inSection = { section: { centerId } };
    await prisma.fileUploadQueueItem.deleteMany({ where: { submission: { assignment: inSection } } });
    await prisma.submission.deleteMany({ where: { assignment: inSection } });
    await prisma.assignment.deleteMany({ where: { OR: [inSection, { createdBy: { centerId } }] } });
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
    const leftover = await prisma.center.findMany({
      where: { name: "Learner workflow centre" },
      select: { id: true },
    });
    for (const center of leftover) await removeCenter(center.id);
    const suffix = crypto.randomUUID().slice(0, 8);
    const center = await prisma.center.create({
      data: { name: "Learner workflow centre", code: `LW${suffix}`, timezone: "UTC" },
      select: { id: true },
    });
    ids.center = center.id;
    const teacher = await prisma.user.create({
      data: {
        centerId: center.id,
        role: "TEACHER",
        email: `teacher-${suffix}@learner-workflow.test`,
        passwordHash: "learner-workflow-not-a-password",
        displayName: "Ada Teacher",
        active: true,
      },
      select: { id: true },
    });
    ids.teacher = teacher.id;

    async function learner(code: string, name: string) {
      return prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { centerId: center.id, role: "STUDENT", active: true },
          select: { id: true },
        });
        const profile = await tx.learnerProfile.create({
          data: {
            userId: user.id,
            centerId: center.id,
            learnerCode: code,
            displayName: name,
            ageBand: "AGE_12_14",
            pinHash: "learner-workflow-not-a-pin",
          },
          select: { id: true },
        });
        return { userId: user.id, learnerId: profile.id };
      });
    }
    const main = await learner(`LA${suffix}`, "Learner A");
    const other = await learner(`LB${suffix}`, "Learner B");
    const withdrawn = await learner(`LC${suffix}`, "Learner C");
    ids.learnerUser = main.userId;
    ids.learnerId = main.learnerId;
    ids.otherUser = other.userId;
    ids.otherLearner = other.learnerId;
    ids.withdrawnUser = withdrawn.userId;

    async function course(title: string, code: string) {
      const row = await prisma.course.create({
        data: { centerId: center.id, title, code, academicYear: 2026, semester: "SEMESTER_1" },
        select: { id: true },
      });
      return row.id;
    }
    ids.english = await course("English", `EN${suffix.slice(0, 4)}`);
    ids.maths = await course("Mathematics", `MA${suffix.slice(0, 4)}`);
    ids.science = await course("Science", `SC${suffix.slice(0, 4)}`);
    ids.otherCourse = await course("Other English", `OE${suffix.slice(0, 4)}`);
    ids.quietCourse = await course("Quiet English", `QE${suffix.slice(0, 4)}`);

    async function group(name: string) {
      const row = await prisma.section.create({
        data: { centerId: center.id, name, courseId: null },
        select: { id: true },
      });
      return row.id;
    }
    ids.morning = await group("Morning Group");
    ids.otherGroup = await group("Other Group");
    ids.emptyGroup = await group("Empty Group");
    ids.quietGroup = await group("Quiet Group");

    async function offering(sectionId: string, courseId: string, active: boolean) {
      const row = await prisma.courseOffering.create({
        data: { sectionId, courseId, active },
        select: { id: true },
      });
      return row.id;
    }
    ids.englishOffering = await offering(ids.morning, ids.english, true);
    ids.mathsOffering = await offering(ids.morning, ids.maths, true);
    ids.scienceOffering = await offering(ids.morning, ids.science, false);
    ids.otherOffering = await offering(ids.otherGroup, ids.otherCourse, true);
    const startsOn = new Date("2026-01-01T00:00:00.000Z");
    await prisma.offeringTeacher.create({
      data: { offeringId: ids.englishOffering, teacherId: ids.teacher, startsOn, endsOn: null },
    });
    await prisma.enrollment.createMany({
      data: [
        { sectionId: ids.morning, learnerId: ids.learnerId, status: "ACTIVE", enrolledOn: startsOn },
        { sectionId: ids.emptyGroup, learnerId: ids.learnerId, status: "ACTIVE", enrolledOn: startsOn },
        { sectionId: ids.quietGroup, learnerId: ids.learnerId, status: "ACTIVE", enrolledOn: startsOn },
        { sectionId: ids.otherGroup, learnerId: ids.otherLearner, status: "ACTIVE", enrolledOn: startsOn },
        {
          sectionId: ids.morning,
          learnerId: withdrawn.learnerId,
          status: "WITHDRAWN",
          enrolledOn: startsOn,
          withdrawnOn: new Date("2026-03-01T00:00:00.000Z"),
        },
      ],
    });

    async function session(sectionId: string, offeringId: string | null, title: string, hour: number, status: "SCHEDULED" | "CANCELLED") {
      const clock = (value: number) => String(value).padStart(2, "0");
      const row = await prisma.classSession.create({
        data: {
          sectionId,
          offeringId,
          title,
          startsAt: new Date(`2026-06-15T${clock(hour)}:00:00.000Z`),
          endsAt: new Date(`2026-06-15T${clock(hour + 1)}:00:00.000Z`),
          deliveryMode: "IN_PERSON",
          status,
        },
        select: { id: true },
      });
      return row.id;
    }
    ids.englishSession = await session(ids.morning, ids.englishOffering, "English class", 8, "SCHEDULED");
    ids.mathsSession = await session(ids.morning, ids.mathsOffering, "Maths class", 10, "SCHEDULED");
    ids.cancelledSession = await session(ids.morning, ids.englishOffering, "English cancelled", 1, "CANCELLED");
    ids.otherSession = await session(ids.otherGroup, ids.otherOffering, "Other class", 8, "SCHEDULED");
    ids.quietSession = await session(ids.quietGroup, null, "Quiet class", 8, "SCHEDULED");

    async function task(sectionId: string, offeringId: string, title: string, kind: "DIGITAL" | "BOTH" | "PAPER") {
      const row = await prisma.assignment.create({
        data: { sectionId, offeringId, title, kind, maxPoints: "10.00", createdById: ids.teacher },
        select: { id: true },
      });
      return row.id;
    }
    ids.englishTask = await task(ids.morning, ids.englishOffering, "English file", "DIGITAL");
    ids.mathsTask = await task(ids.morning, ids.mathsOffering, "Maths file", "BOTH");
    ids.paperTask = await task(ids.morning, ids.englishOffering, "English paper", "PAPER");
    ids.scienceTask = await task(ids.morning, ids.scienceOffering, "Science file", "DIGITAL");
    ids.otherTask = await task(ids.otherGroup, ids.otherOffering, "Other file", "DIGITAL");

    const wide = await prisma.resource.create({
      data: {
        courseId: ids.english,
        sectionId: null,
        offeringId: null,
        createdById: ids.teacher,
        title: "English for every group",
        resourceType: "TEXT",
        bodyText: "Shared English reading.",
      },
      select: { id: true },
    });
    const englishOnly = await prisma.resource.create({
      data: {
        courseId: ids.english,
        sectionId: ids.morning,
        offeringId: ids.englishOffering,
        createdById: ids.teacher,
        title: "English for this group",
        resourceType: "TEXT",
        bodyText: "Morning English only.",
      },
      select: { id: true },
    });
    const mathsOnly = await prisma.resource.create({
      data: {
        courseId: ids.maths,
        sectionId: ids.morning,
        offeringId: ids.mathsOffering,
        createdById: ids.teacher,
        title: "Maths for this group",
        resourceType: "TEXT",
        bodyText: "Morning Maths only.",
      },
      select: { id: true },
    });
    ids.wideText = wide.id;
    ids.englishText = englishOnly.id;
    ids.mathsText = mathsOnly.id;

    const device = await prisma.device.create({
      data: { id: crypto.randomUUID(), centerId: center.id, label: "Learner phone", registeredById: ids.teacher },
      select: { id: true },
    });
    ids.ownSubmission = crypto.randomUUID();
    ids.otherSubmission = crypto.randomUUID();
    ids.scienceSubmission = crypto.randomUUID();
    await prisma.submission.createMany({
      data: [
        stored(ids.ownSubmission, ids.englishTask, ids.learnerId, ids.learnerUser, device.id, `${suffix}-a`),
        stored(ids.otherSubmission, ids.otherTask, ids.otherLearner, ids.otherUser, device.id, `${suffix}-b`),
        stored(ids.scienceSubmission, ids.scienceTask, ids.learnerId, ids.learnerUser, device.id, `${suffix}-c`),
      ],
    });
  });

  afterAll(async () => {
    await assertConnectedTestDatabase();
    if (ids.center) await removeCenter(ids.center);
    await prisma.$disconnect();
  });

  async function actor(userId: string) {
    const loaded = await loadActor(userId, now);
    if (!loaded) throw new Error("missing actor");
    return loaded;
  }

  it("shows only actively enrolled groups, as separate subjects", async () => {
    const learner = await actor(ids.learnerUser);
    const other = await actor(ids.otherUser);
    const withdrawn = await actor(ids.withdrawnUser);
    const listed = await listLearnerSections(learner);
    expect(listed.map((section) => section.name).sort()).toEqual(["Empty Group", "Morning Group", "Quiet Group"]);
    expect(listed.some((section) => section.id === ids.otherGroup)).toBe(false);
    expect(await listLearnerSections(withdrawn)).toEqual([]);
    expect((await listLearnerSections(other)).map((section) => section.id)).toEqual([ids.otherGroup]);

    expect(await readLearnerSection(learner, ids.otherGroup)).toBeNull();
    expect(await readLearnerSection(other, ids.morning)).toBeNull();
    const morning = await readLearnerSection(learner, ids.morning);
    expect(morning?.activeOfferings.map((offering) => offering.courseTitle).sort()).toEqual(["English", "Mathematics"]);
    expect(morning?.activeOfferings.some((offering) => offering.id === ids.scienceOffering)).toBe(false);
    expect(morning?.activeOfferings.find((offering) => offering.id === ids.englishOffering)?.teacherNames).toEqual(["Ada Teacher"]);
    const empty = await readLearnerSection(learner, ids.emptyGroup);
    expect(empty?.activeOfferings).toEqual([]);
    expect(empty?.courseTitle).toBe("No subject linked yet");
  });

  it("opens one active subject and refuses a forged or retired one", async () => {
    const learner = await actor(ids.learnerUser);
    const english = await readLearnerOffering(learner, ids.englishOffering, prisma, now);
    expect(english?.label).toBe("English — Morning Group");
    expect(english?.resources.map((resource) => resource.id).sort()).toEqual([ids.englishText, ids.wideText].sort());
    expect(english?.resources.some((resource) => resource.id === ids.mathsText)).toBe(false);
    expect(english?.classes.map((meeting) => meeting.title).sort()).toEqual(["English cancelled", "English class"]);
    expect(english?.classes.find((meeting) => meeting.id === ids.cancelledSession)?.statusLabel).toBe("Cancelled");
    expect(english?.classes.some((meeting) => meeting.id === ids.mathsSession)).toBe(false);
    expect(english?.homework.map((item) => item.title)).toEqual(["English file"]);
    expect(english?.paperTasks.map((task) => task.title)).toEqual(["English paper"]);

    const maths = await readLearnerOffering(learner, ids.mathsOffering, prisma, now);
    expect(maths?.resources.map((resource) => resource.id)).toEqual([ids.mathsText]);
    expect(maths?.classes.map((meeting) => meeting.id)).toEqual([ids.mathsSession]);
    expect(maths?.homework.map((item) => item.title)).toEqual(["Maths file"]);

    expect(await readLearnerOffering(learner, ids.scienceOffering)).toBeNull();
    expect(await readLearnerOffering(learner, ids.otherOffering)).toBeNull();
    expect(await readLearnerOffering(learner, crypto.randomUUID())).toBeNull();
    expect(await readLearnerOffering(learner, ids.morning)).toBeNull();
    expect(await readLearnerOffering(learner, ids.english)).toBeNull();
  });

  it("shows the current and upcoming meetings after many older classes", async () => {
    const learner = await actor(ids.learnerUser);
    const created: string[] = [];
    try {
      for (let index = 0; index < 13; index += 1) {
        const day = String(index + 1).padStart(2, "0");
        const row = await prisma.classSession.create({
          data: {
            sectionId: ids.morning,
            offeringId: ids.englishOffering,
            title: `Old English ${day}`,
            startsAt: new Date(`2026-05-${day}T08:00:00.000Z`),
            endsAt: new Date(`2026-05-${day}T09:00:00.000Z`),
            deliveryMode: "IN_PERSON",
            status: "SCHEDULED",
          },
          select: { id: true },
        });
        created.push(row.id);
      }
      const held = await prisma.classSession.create({
        data: {
          sectionId: ids.morning,
          offeringId: ids.englishOffering,
          title: "English held",
          startsAt: new Date("2026-06-15T02:00:00.000Z"),
          endsAt: new Date("2026-06-15T03:00:00.000Z"),
          deliveryMode: "IN_PERSON",
          status: "HELD",
        },
        select: { id: true },
      });
      const upcoming = await prisma.classSession.create({
        data: {
          sectionId: ids.morning,
          offeringId: ids.englishOffering,
          title: "English next",
          startsAt: new Date("2026-06-16T09:00:00.000Z"),
          endsAt: new Date("2026-06-16T10:00:00.000Z"),
          deliveryMode: "IN_PERSON",
          status: "SCHEDULED",
        },
        select: { id: true },
      });
      created.push(held.id, upcoming.id);

      const page = await readLearnerOffering(learner, ids.englishOffering, prisma, now);
      const titles = page?.classes.map((meeting) => meeting.title) ?? [];
      expect(titles.some((title) => title.startsWith("Old English"))).toBe(false);
      expect(titles).toEqual(["English cancelled", "English held", "English class", "English next"]);
      expect(page?.classes.find((meeting) => meeting.title === "English cancelled")?.statusLabel).toBe("Cancelled");
      expect(page?.classes.find((meeting) => meeting.title === "English held")?.statusLabel).toBe("Held");
      expect(page?.classes.find((meeting) => meeting.title === "English class")?.statusLabel).toBe("Scheduled");
    } finally {
      if (created.length > 0) await prisma.classSession.deleteMany({ where: { id: { in: created } } });
    }
  });

  it("keeps an old section file on that group when another group studies the same course", async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const course = await prisma.course.create({
      data: {
        centerId: ids.center,
        title: "Shared literacy",
        code: `SL${suffix}`,
        academicYear: 2026,
        semester: "SEMESTER_1",
      },
      select: { id: true },
    });
    const sectionA = await prisma.section.create({
      data: { centerId: ids.center, name: `Legacy A ${suffix}`, courseId: null },
      select: { id: true },
    });
    const sectionB = await prisma.section.create({
      data: { centerId: ids.center, name: `Legacy B ${suffix}`, courseId: null },
      select: { id: true },
    });
    // The course link is stored before any offering exists, so the database
    // leaves the file's offering empty. A later offering must not rewrite it.
    await prisma.section.update({ where: { id: sectionA.id }, data: { courseId: course.id } });
    await prisma.section.update({ where: { id: sectionB.id }, data: { courseId: course.id } });
    const legacy = await prisma.resource.create({
      data: {
        courseId: course.id,
        sectionId: sectionA.id,
        offeringId: null,
        createdById: ids.teacher,
        title: "Legacy group A file",
        resourceType: "PDF",
        storageKey: `course-resources/legacy-${suffix}`,
        mimeType: "application/pdf",
        byteSize: 12,
        checksumSha256: "ab".repeat(32),
      },
      select: { id: true, offeringId: true },
    });
    const offeringA = await prisma.courseOffering.create({
      data: { sectionId: sectionA.id, courseId: course.id, active: true },
      select: { id: true },
    });
    const offeringB = await prisma.courseOffering.create({
      data: { sectionId: sectionB.id, courseId: course.id, active: true },
      select: { id: true },
    });
    const stillLegacy = await prisma.resource.findUniqueOrThrow({
      where: { id: legacy.id },
      select: { offeringId: true, sectionId: true },
    });
    const wide = await prisma.resource.create({
      data: {
        courseId: course.id,
        sectionId: null,
        offeringId: null,
        createdById: ids.teacher,
        title: "Shared literacy file",
        resourceType: "PDF",
        storageKey: `course-resources/wide-${suffix}`,
        mimeType: "application/pdf",
        byteSize: 12,
        checksumSha256: "ab".repeat(32),
      },
      select: { id: true },
    });
    const onlyA = await prisma.resource.create({
      data: {
        courseId: course.id,
        sectionId: sectionA.id,
        offeringId: offeringA.id,
        createdById: ids.teacher,
        title: "Offering A file",
        resourceType: "PDF",
        storageKey: `course-resources/offering-a-${suffix}`,
        mimeType: "application/pdf",
        byteSize: 12,
        checksumSha256: "ab".repeat(32),
      },
      select: { id: true },
    });
    const enrolledOn = new Date("2026-01-01T00:00:00.000Z");
    const learnerA = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { centerId: ids.center, role: "STUDENT", active: true },
        select: { id: true },
      });
      const profile = await tx.learnerProfile.create({
        data: {
          userId: user.id,
          centerId: ids.center,
          learnerCode: `GA${suffix}`,
          displayName: "Group A learner",
          ageBand: "AGE_12_14",
          pinHash: "legacy-resource-not-a-pin",
        },
        select: { id: true },
      });
      return { userId: user.id, learnerId: profile.id };
    });
    const learnerB = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { centerId: ids.center, role: "STUDENT", active: true },
        select: { id: true },
      });
      const profile = await tx.learnerProfile.create({
        data: {
          userId: user.id,
          centerId: ids.center,
          learnerCode: `GB${suffix}`,
          displayName: "Group B learner",
          ageBand: "AGE_12_14",
          pinHash: "legacy-resource-not-a-pin",
        },
        select: { id: true },
      });
      return { userId: user.id, learnerId: profile.id };
    });
    await prisma.enrollment.createMany({
      data: [
        { sectionId: sectionA.id, learnerId: learnerA.learnerId, status: "ACTIVE", enrolledOn },
        { sectionId: sectionB.id, learnerId: learnerB.learnerId, status: "ACTIVE", enrolledOn },
      ],
    });

    try {
      expect(stillLegacy).toEqual({ offeringId: null, sectionId: sectionA.id });
      const actorA = await actor(learnerA.userId);
      const actorB = await actor(learnerB.userId);
      const pageA = await readLearnerOffering(actorA, offeringA.id, prisma, now);
      const pageB = await readLearnerOffering(actorB, offeringB.id, prisma, now);
      const titlesA = pageA?.resources.map((resource) => resource.title).sort();
      const titlesB = pageB?.resources.map((resource) => resource.title).sort();
      expect(titlesA).toEqual(["Legacy group A file", "Offering A file", "Shared literacy file"]);
      expect(titlesB).toEqual(["Shared literacy file"]);

      expect(await readResourceForDownload(actorA, legacy.id)).not.toBeNull();
      expect(await readResourceForDownload(actorB, legacy.id)).toBeNull();
      expect(await readResourceForDownload(actorA, wide.id)).not.toBeNull();
      expect(await readResourceForDownload(actorB, wide.id)).not.toBeNull();
      expect(await readResourceForDownload(actorA, onlyA.id)).not.toBeNull();
      expect(await readResourceForDownload(actorB, onlyA.id)).toBeNull();

      await prisma.section.update({ where: { id: sectionA.id }, data: { courseId: null } });
      await prisma.courseOffering.update({ where: { id: offeringA.id }, data: { active: false } });
      expect(await readResourceForDownload(actorA, legacy.id)).toBeNull();
    } finally {
      await prisma.resource.deleteMany({ where: { id: { in: [legacy.id, wide.id, onlyA.id] } } });
      await prisma.enrollment.deleteMany({ where: { sectionId: { in: [sectionA.id, sectionB.id] } } });
      await prisma.courseOffering.deleteMany({ where: { id: { in: [offeringA.id, offeringB.id] } } });
      await prisma.section.deleteMany({ where: { id: { in: [sectionA.id, sectionB.id] } } });
      await prisma.course.deleteMany({ where: { id: course.id } });
      // A student account and its profile must disappear together. The database
      // checks that at the end of the transaction, not after the first delete.
      await prisma.$transaction(async (tx) => {
        await tx.learnerProfile.deleteMany({ where: { id: { in: [learnerA.learnerId, learnerB.learnerId] } } });
        await tx.user.deleteMany({ where: { id: { in: [learnerA.userId, learnerB.userId] } } });
      });
    }
  });

  it("keeps an old group file with the teacher assigned to that group", async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const course = await prisma.course.create({
      data: {
        centerId: ids.center,
        title: "Shared numeracy",
        code: `SN${suffix}`,
        academicYear: 2026,
        semester: "SEMESTER_1",
      },
      select: { id: true },
    });
    const sectionA = await prisma.section.create({
      data: { centerId: ids.center, name: `Teacher group A ${suffix}`, courseId: null },
      select: { id: true },
    });
    const sectionB = await prisma.section.create({
      data: { centerId: ids.center, name: `Teacher group B ${suffix}`, courseId: null },
      select: { id: true },
    });
    await prisma.section.update({ where: { id: sectionA.id }, data: { courseId: course.id } });
    await prisma.section.update({ where: { id: sectionB.id }, data: { courseId: course.id } });
    const file = {
      createdById: ids.teacher,
      resourceType: "PDF" as const,
      mimeType: "application/pdf",
      byteSize: 12,
      checksumSha256: "ab".repeat(32),
    };
    const legacy = await prisma.resource.create({
      data: {
        ...file,
        courseId: course.id,
        sectionId: sectionA.id,
        offeringId: null,
        title: "Legacy numeracy group A",
        storageKey: `course-resources/teacher-legacy-${suffix}`,
      },
      select: { id: true, offeringId: true },
    });
    const offeringA = await prisma.courseOffering.create({
      data: { sectionId: sectionA.id, courseId: course.id, active: true },
      select: { id: true },
    });
    const offeringB = await prisma.courseOffering.create({
      data: { sectionId: sectionB.id, courseId: course.id, active: true },
      select: { id: true },
    });
    const wide = await prisma.resource.create({
      data: {
        ...file,
        courseId: course.id,
        sectionId: null,
        offeringId: null,
        title: "Numeracy for every group",
        storageKey: `course-resources/teacher-wide-${suffix}`,
      },
      select: { id: true },
    });
    const onlyA = await prisma.resource.create({
      data: {
        ...file,
        courseId: course.id,
        sectionId: sectionA.id,
        offeringId: offeringA.id,
        title: "Numeracy offering A",
        storageKey: `course-resources/teacher-offering-a-${suffix}`,
      },
      select: { id: true },
    });
    const startsOn = new Date("2026-01-01T00:00:00.000Z");
    async function staff(role: "TEACHER" | "ADMIN", name: string) {
      return prisma.user.create({
        data: {
          centerId: ids.center,
          role,
          email: `${name}-${suffix}@legacy-teacher.test`,
          passwordHash: "legacy-teacher-not-a-password",
          displayName: name,
          active: true,
        },
        select: { id: true },
      });
    }
    const teacherA = await staff("TEACHER", "teacher-a");
    const teacherB = await staff("TEACHER", "teacher-b");
    const admin = await staff("ADMIN", "admin");
    await prisma.offeringTeacher.createMany({
      data: [
        { offeringId: offeringA.id, teacherId: teacherA.id, startsOn, endsOn: null },
        { offeringId: offeringB.id, teacherId: teacherB.id, startsOn, endsOn: null },
      ],
    });
    const learnerA = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { centerId: ids.center, role: "STUDENT", active: true },
        select: { id: true },
      });
      const profile = await tx.learnerProfile.create({
        data: {
          userId: user.id,
          centerId: ids.center,
          learnerCode: `TA${suffix}`,
          displayName: "Teacher-test learner A",
          ageBand: "AGE_12_14",
          pinHash: "legacy-teacher-not-a-pin",
        },
        select: { id: true },
      });
      return { userId: user.id, learnerId: profile.id };
    });
    const learnerB = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { centerId: ids.center, role: "STUDENT", active: true },
        select: { id: true },
      });
      const profile = await tx.learnerProfile.create({
        data: {
          userId: user.id,
          centerId: ids.center,
          learnerCode: `TB${suffix}`,
          displayName: "Teacher-test learner B",
          ageBand: "AGE_12_14",
          pinHash: "legacy-teacher-not-a-pin",
        },
        select: { id: true },
      });
      return { userId: user.id, learnerId: profile.id };
    });
    await prisma.enrollment.createMany({
      data: [
        { sectionId: sectionA.id, learnerId: learnerA.learnerId, status: "ACTIVE", enrolledOn: startsOn },
        { sectionId: sectionB.id, learnerId: learnerB.learnerId, status: "ACTIVE", enrolledOn: startsOn },
      ],
    });

    try {
      const stored = await prisma.resource.findUniqueOrThrow({
        where: { id: legacy.id },
        select: { offeringId: true },
      });
      expect(stored.offeringId).toBeNull();
      expect(legacy.offeringId).toBeNull();

      const assignedA = await actor(teacherA.id);
      const assignedB = await actor(teacherB.id);
      const adminActor = await actor(admin.id);
      const pageA = await readAssignedOffering(assignedA, offeringA.id);
      const pageB = await readAssignedOffering(assignedB, offeringB.id);
      expect(pageA?.resources.map((resource) => resource.title).sort()).toEqual([
        "Legacy numeracy group A",
        "Numeracy for every group",
        "Numeracy offering A",
      ]);
      expect(pageB?.resources.map((resource) => resource.title)).toEqual(["Numeracy for every group"]);

      expect(await readResourceForDownload(assignedA, legacy.id)).not.toBeNull();
      expect(await readResourceForDownload(assignedB, legacy.id)).toBeNull();
      expect(await readPrivateFile(assignedA, legacy.id)).not.toBeNull();
      expect(await readPrivateFile(assignedB, legacy.id)).toBeNull();
      expect(await readResourceForDownload(assignedA, wide.id)).not.toBeNull();
      expect(await readResourceForDownload(assignedB, wide.id)).not.toBeNull();
      expect(await readResourceForDownload(assignedA, onlyA.id)).not.toBeNull();
      expect(await readResourceForDownload(assignedB, onlyA.id)).toBeNull();
      expect(await readPrivateFile(assignedB, onlyA.id)).toBeNull();

      const catalogue = await readCourse(adminActor, course.id);
      expect(catalogue?.resources.map((resource) => resource.id)).toEqual([wide.id]);
      expect(await readResourceForDownload(adminActor, legacy.id)).toBeNull();
      expect(await readPrivateFile(adminActor, legacy.id)).toBeNull();
      expect(await readResourceForDownload(adminActor, onlyA.id)).toBeNull();

      const studentA = await actor(learnerA.userId);
      const studentB = await actor(learnerB.userId);
      expect((await readLearnerOffering(studentA, offeringA.id, prisma, now))?.resources.map((resource) => resource.title).sort()).toEqual([
        "Legacy numeracy group A",
        "Numeracy for every group",
        "Numeracy offering A",
      ]);
      expect((await readLearnerOffering(studentB, offeringB.id, prisma, now))?.resources.map((resource) => resource.title)).toEqual([
        "Numeracy for every group",
      ]);
      expect(await readResourceForDownload(studentA, legacy.id)).not.toBeNull();
      expect(await readResourceForDownload(studentB, legacy.id)).toBeNull();
    } finally {
      await prisma.resource.deleteMany({ where: { id: { in: [legacy.id, wide.id, onlyA.id] } } });
      await prisma.offeringTeacher.deleteMany({ where: { offeringId: { in: [offeringA.id, offeringB.id] } } });
      await prisma.enrollment.deleteMany({ where: { sectionId: { in: [sectionA.id, sectionB.id] } } });
      await prisma.courseOffering.deleteMany({ where: { id: { in: [offeringA.id, offeringB.id] } } });
      await prisma.section.deleteMany({ where: { id: { in: [sectionA.id, sectionB.id] } } });
      await prisma.course.deleteMany({ where: { id: course.id } });
      await prisma.$transaction(async (tx) => {
        await tx.learnerProfile.deleteMany({ where: { id: { in: [learnerA.learnerId, learnerB.learnerId] } } });
        await tx.user.deleteMany({
          where: { id: { in: [teacherA.id, teacherB.id, admin.id, learnerA.userId, learnerB.userId] } },
        });
      });
    }
  });

  it("shows a course-less group before and after a subject is linked", async () => {
    const before = await actor(ids.learnerUser);
    expect((await readLearnerSection(before, ids.emptyGroup))?.activeOfferings).toEqual([]);
    const linked = await prisma.courseOffering.create({
      data: { sectionId: ids.emptyGroup, courseId: ids.quietCourse, active: true },
      select: { id: true },
    });
    try {
      const after = await actor(ids.learnerUser);
      const page = await readLearnerSection(after, ids.emptyGroup);
      expect(page?.activeOfferings.map((offering) => offering.id)).toEqual([linked.id]);
      const opened = await readLearnerOffering(after, linked.id);
      expect(opened?.courseTitle).toBe("Quiet English");
      expect(opened?.sectionName).toBe("Empty Group");
    } finally {
      await prisma.courseOffering.deleteMany({ where: { id: linked.id } });
    }
  });

  it("names each class by its offering and hides another group's week", async () => {
    const learner = await actor(ids.learnerUser);
    const week = await listLearnerWeek(learner, "2026-06-15", now);
    expect(week.ok).toBe(true);
    if (!week.ok) return;
    const names = week.sessions.map((session) => [session.courseName, session.detail]);
    expect(names).toContainEqual(["English", "Morning Group"]);
    expect(names).toContainEqual(["Mathematics", "Morning Group"]);
    expect(week.sessions.some((session) => session.id === ids.otherSession)).toBe(false);
    expect(week.sessions.some((session) => session.id === ids.cancelledSession)).toBe(false);
    expect(week.sessions.some((session) => session.id === ids.quietSession)).toBe(false);

    const today = await listTodayClasses(learner, now);
    expect(today.ok).toBe(true);
    if (!today.ok) return;
    expect(today.classes.map((item) => item.courseTitle).sort()).toEqual(["English", "Mathematics"]);
    expect(today.classes.every((item) => item.sectionId === ids.morning)).toBe(true);
  });

  it("shows an old class only while the group has exactly one subject", async () => {
    const before = await actor(ids.learnerUser);
    const hidden = await listLearnerWeek(before, "2026-06-15", now);
    expect(hidden.ok).toBe(true);
    if (!hidden.ok) return;
    expect(hidden.sessions.some((session) => session.id === ids.quietSession)).toBe(false);

    const only = await prisma.courseOffering.create({
      data: { sectionId: ids.quietGroup, courseId: ids.quietCourse, active: true },
      select: { id: true },
    });
    try {
      const one = await actor(ids.learnerUser);
      const shown = await listLearnerWeek(one, "2026-06-15", now);
      expect(shown.ok).toBe(true);
      if (!shown.ok) return;
      expect(shown.sessions.find((session) => session.id === ids.quietSession)?.courseName).toBe("Quiet English");

      const second = await prisma.courseOffering.create({
        data: { sectionId: ids.quietGroup, courseId: ids.english, active: true },
        select: { id: true },
      });
      try {
        const two = await actor(ids.learnerUser);
        const ambiguous = await listLearnerWeek(two, "2026-06-15", now);
        expect(ambiguous.ok).toBe(true);
        if (!ambiguous.ok) return;
        expect(ambiguous.sessions.some((session) => session.id === ids.quietSession)).toBe(false);
        const page = await readLearnerOffering(two, only.id, prisma, now);
        expect(page?.classes.some((meeting) => meeting.id === ids.quietSession)).toBe(false);
      } finally {
        await prisma.courseOffering.deleteMany({ where: { id: second.id } });
      }
    } finally {
      await prisma.courseOffering.deleteMany({ where: { id: only.id } });
    }
  });

  it("limits homework and submission downloads to the learner's own active subject", async () => {
    const learner = await actor(ids.learnerUser);
    const homework = await listLearnerHomework(learner);
    expect(homework?.map((item) => item.title).sort()).toEqual(["English file", "Maths file"]);
    expect(homework?.map((item) => `${item.courseTitle} — ${item.sectionName}`).sort()).toEqual([
      "English — Morning Group",
      "Mathematics — Morning Group",
    ]);
    expect(homework?.some((item) => item.title === "English paper" || item.title === "Science file" || item.title === "Other file")).toBe(false);

    const deps = {
      db: prismaSubmissionDb(prisma),
      storage: storage(),
      now,
      registerDevice: async () => ({ ok: true as const, deviceId: crypto.randomUUID() }),
    };
    expect((await downloadSubmission(learner, ids.ownSubmission, deps)).status).toBe(200);
    expect((await downloadSubmission(learner, ids.otherSubmission, deps)).status).toBe(404);
    expect((await downloadSubmission(learner, ids.scienceSubmission, deps)).status).toBe(404);
    const other = await actor(ids.otherUser);
    expect((await downloadSubmission(other, ids.ownSubmission, deps)).status).toBe(404);
  });

  it("keeps learner navigation and pages free of a second schedule and of staff controls", () => {
    const labels = navigationFor("STUDENT").items.map((item) => item.label);
    expect(labels).toEqual(["Home", "My sections", "Homework", "This phone"]);
    expect(labels).not.toContain("Today's classes");
    const home = readFileSync("components/learner-home.tsx", "utf8");
    const student = readFileSync("app/(signed)/student/page.tsx", "utf8");
    const section = readFileSync("app/(signed)/student/sections/[sectionId]/page.tsx", "utf8");
    const offering = readFileSync("app/(signed)/student/offerings/[offeringId]/page.tsx", "utf8");
    expect(home).not.toContain("Today's classes");
    expect(student).toContain("WeekBoard");
    expect(student).not.toContain("listTodayClasses");
    expect(section).not.toContain("AddResourceForm");
    expect(offering).not.toContain("AddResourceForm");
    expect(offering).not.toContain("Gradebook");
    expect(offering).not.toContain("createCourse");
    expect(navigationFor("CENTER_DIRECTOR").items.map((item) => item.href)).toContain("/offerings");
    expect(navigationFor("TEACHER").items.map((item) => item.label)).toContain("Gradebook");
  });
});

function stored(id: string, assignmentId: string, learnerId: string, userId: string, deviceId: string, suffix: string) {
  return {
    id,
    clientSubmissionId: `learner-${suffix}`,
    assignmentId,
    learnerId,
    submittedById: userId,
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

function storage(): StorageAdapter {
  return {
    async presignPut() {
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
}
