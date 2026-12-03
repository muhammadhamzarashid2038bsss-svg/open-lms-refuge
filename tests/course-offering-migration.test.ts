import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../lib/db";

// Same shape as uid() in prisma/seed.ts. Used only to recognise the original
// demo grade rows. Later saves in this database use random ids.
function seededGradeId(n: number): string {
  return `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
}

const seededGradeIds = Array.from({ length: 120 }, (_, offset) => seededGradeId(3000 + offset));

function utcDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe("course offering expand migration", () => {
  it("gives every section one offering of its current course and keeps courseId", async () => {
    const columns = await prisma.$queryRaw<Array<{ column_name: string; is_nullable: string }>>`
      SELECT column_name, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'sections'
        AND column_name IN ('courseId', 'centerId')
    `;
    const byName = new Map(columns.map((column) => [column.column_name, column.is_nullable]));
    // The column stays. A new learner group can leave it empty until a subject
    // is linked, so the database now allows null. Existing rows still have it.
    expect(byName.get("courseId")).toBe("YES");
    expect(byName.get("centerId")).toBe("NO");

    const attendanceOffering = await prisma.$queryRaw<Array<{ column_name: string }>>`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'attendance_records'
        AND column_name = 'offeringId'
    `;
    expect(attendanceOffering).toHaveLength(0);

    const sections = await prisma.section.findMany({
      where: { center: { code: "DEMO" } },
      select: {
        id: true,
        courseId: true,
        centerId: true,
        course: { select: { centerId: true, title: true, code: true } },
        offerings: {
          select: { id: true, courseId: true, legacySectionId: true, active: true },
        },
      },
    });
    expect(sections.length).toBeGreaterThan(0);
    for (const section of sections) {
      expect(section.courseId).toBeTruthy();
      expect(section.centerId).toBe(section.course?.centerId);
      expect(section.offerings).toHaveLength(1);
      expect(section.offerings[0]?.courseId).toBe(section.courseId);
      expect(section.offerings[0]?.legacySectionId).toBe(section.id);
      expect(section.offerings[0]?.active).toBe(true);
    }

    const demoCourse = sections.find((section) => section.course?.code === "ENG-NUM");
    expect(demoCourse?.course?.title).toBe("Demo English and Number Sense");
  });

  it("copies morning and afternoon teacher assignments without choosing a primary", async () => {
    const primaryColumn = await prisma.$queryRaw<Array<{ column_name: string }>>`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'offering_teachers'
        AND column_name ILIKE '%primary%'
    `;
    expect(primaryColumn).toHaveLength(0);

    const mismatched = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT count(*)::bigint AS count
      FROM "section_teachers" AS source
      FULL OUTER JOIN "offering_teachers" AS copy ON copy."id" = source."id"
      LEFT JOIN "course_offerings" AS offering ON offering."id" = copy."offeringId"
      WHERE source."id" IS NULL
         OR copy."id" IS NULL
         OR copy."teacherId" IS DISTINCT FROM source."teacherId"
         OR copy."startsOn" IS DISTINCT FROM source."startsOn"
         OR copy."endsOn" IS DISTINCT FROM source."endsOn"
         OR copy."accessClosed" IS DISTINCT FROM source."accessClosed"
         OR offering."sectionId" IS DISTINCT FROM source."sectionId"
    `;
    expect(Number(mismatched[0]?.count ?? 1)).toBe(0);

    const morning = await prisma.courseOffering.findFirstOrThrow({
      where: {
        section: { name: "Morning Group", course: { code: "ENG-NUM", center: { code: "DEMO" } } },
      },
      select: {
        teachers: {
          select: {
            endsOn: true,
            accessClosed: true,
            teacher: { select: { email: true } },
          },
        },
      },
    });
    const morningOpen = morning.teachers.filter((row) => row.endsOn === null);
    expect(morningOpen.map((row) => row.teacher.email).sort()).toEqual([
      "teacher.one@demo.invalid",
      "teacher.three@demo.invalid",
    ]);
    expect(morningOpen.every((row) => row.accessClosed === false)).toBe(true);

    const afternoon = await prisma.courseOffering.findFirstOrThrow({
      where: {
        section: { name: "Afternoon Group", course: { code: "ENG-NUM", center: { code: "DEMO" } } },
      },
      select: {
        teachers: {
          select: {
            startsOn: true,
            endsOn: true,
            accessClosed: true,
            teacher: { select: { email: true } },
          },
        },
      },
    });
    const afternoonByEmail = new Map(afternoon.teachers.map((row) => [row.teacher.email, row]));
    const previous = afternoonByEmail.get("teacher.three@demo.invalid");
    const current = afternoonByEmail.get("teacher.two@demo.invalid");
    expect(previous?.accessClosed).toBe(false);
    expect(current?.accessClosed).toBe(false);
    expect(previous ? utcDay(previous.startsOn) : null).toBe("2026-09-01");
    expect(previous?.endsOn ? utcDay(previous.endsOn) : null).toBe("2026-10-05");
    expect(current ? utcDay(current.startsOn) : null).toBe("2026-10-06");
    expect(current?.endsOn).toBeNull();
  });

  it("points meetings, tasks, notes, handoffs, and restricted materials at the section offering", async () => {
    const gaps = await prisma.$queryRaw<Array<{ label: string; count: bigint }>>`
      SELECT 'session' AS label, count(*)::bigint AS count
      FROM "class_sessions" AS row
      LEFT JOIN "course_offerings" AS offering ON offering."id" = row."offeringId"
      WHERE offering."id" IS NULL OR offering."sectionId" IS DISTINCT FROM row."sectionId"
      UNION ALL
      SELECT 'assignment', count(*)::bigint
      FROM "assignments" AS row
      LEFT JOIN "course_offerings" AS offering ON offering."id" = row."offeringId"
      WHERE offering."id" IS NULL OR offering."sectionId" IS DISTINCT FROM row."sectionId"
      UNION ALL
      SELECT 'note', count(*)::bigint
      FROM "progress_notes" AS row
      LEFT JOIN "course_offerings" AS offering ON offering."id" = row."offeringId"
      WHERE offering."id" IS NULL OR offering."sectionId" IS DISTINCT FROM row."sectionId"
      UNION ALL
      SELECT 'handoff', count(*)::bigint
      FROM "handoff_reports" AS row
      LEFT JOIN "course_offerings" AS offering ON offering."id" = row."offeringId"
      WHERE offering."id" IS NULL OR offering."sectionId" IS DISTINCT FROM row."sectionId"
      UNION ALL
      SELECT 'restricted-resource', count(*)::bigint
      FROM "resources" AS row
      LEFT JOIN "course_offerings" AS offering ON offering."id" = row."offeringId"
      WHERE row."sectionId" IS NOT NULL
        AND (
          offering."id" IS NULL
          OR offering."sectionId" IS DISTINCT FROM row."sectionId"
          OR offering."courseId" IS DISTINCT FROM row."courseId"
        )
      UNION ALL
      SELECT 'course-wide-resource', count(*)::bigint
      FROM "resources"
      WHERE "sectionId" IS NULL AND "offeringId" IS NOT NULL
    `;
    for (const gap of gaps) expect(Number(gap.count)).toBe(0);

    const demoResources = await prisma.resource.findMany({
      where: { course: { code: "ENG-NUM", center: { code: "DEMO" } } },
      select: {
        title: true,
        sectionId: true,
        offeringId: true,
        storageKey: true,
        offering: { select: { section: { select: { name: true } } } },
      },
    });
    const byTitle = new Map(demoResources.map((resource) => [resource.title, resource]));
    expect(byTitle.get("Demo textbook link")?.offeringId).toBeNull();
    expect(byTitle.get("Demo alphabet practice PDF")?.offeringId).toBeNull();
    expect(byTitle.get("Demo alphabet practice PDF")?.storageKey).toBe("private/demo/resources/alphabet-practice.pdf");
    expect(byTitle.get("Demo reading list")?.offeringId).toBeNull();
    expect(byTitle.get("Demo counting video link")?.offeringId).toBeNull();
    expect(byTitle.get("Demo letter sounds")?.offering?.section.name).toBe("Morning Group");
    expect(byTitle.get("Demo letter sounds")?.storageKey).toBe("private/demo/resources/letter-sounds.mp3");
    expect(byTitle.get("Demo number practice link")?.offering?.section.name).toBe("Afternoon Group");

    const handoff = await prisma.handoffReport.findFirstOrThrow({
      where: { sourceKey: "seed:afternoon-teacher-three" },
      select: {
        sectionNameSnapshot: true,
        courseTitleSnapshot: true,
        offering: { select: { section: { select: { name: true } }, course: { select: { title: true } } } },
      },
    });
    expect(handoff.sectionNameSnapshot).toBe("Afternoon Group");
    expect(handoff.courseTitleSnapshot).toBe("Demo English and Number Sense");
    expect(handoff.offering?.section.name).toBe("Afternoon Group");
    expect(handoff.offering?.course.title).toBe("Demo English and Number Sense");
  });

  it("leaves enrolments, attendance, grades, and submission keys unchanged", async () => {
    const demo = await prisma.center.findUniqueOrThrow({ where: { code: "DEMO" }, select: { id: true } });
    const enrollments = await prisma.enrollment.findMany({
      where: { section: { course: { centerId: demo.id } } },
      select: { learnerId: true, learner: { select: { learnerCode: true } } },
    });
    expect(enrollments).toHaveLength(30);
    expect(enrollments.map((row) => row.learner.learnerCode).sort()).toEqual(
      Array.from({ length: 30 }, (_, index) => `LNR-${String(index + 1).padStart(4, "0")}`),
    );
    expect(new Set(enrollments.map((row) => row.learnerId)).size).toBe(30);

    expect(
      await prisma.attendanceRecord.count({
        where: { learner: { centerId: demo.id }, clientEventId: { startsWith: "demo-att-" } },
      }),
    ).toBe(331);
    const correction = await prisma.attendanceRecord.findMany({
      where: { clientEventId: { in: ["demo-att-morning-2-4", "demo-att-morning-2-4-correction"] } },
      select: { clientEventId: true, correctsRecordId: true, status: true },
      orderBy: { clientEventId: "asc" },
    });
    expect(correction.map((row) => [row.clientEventId, row.status, row.correctsRecordId])).toEqual([
      ["demo-att-morning-2-4", "ABSENT", null],
      ["demo-att-morning-2-4-correction", "PRESENT", null],
    ]);

    expect(
      await prisma.gradeEntry.count({
        where: { learner: { centerId: demo.id }, id: { in: seededGradeIds } },
      }),
    ).toBe(120);

    const files = await prisma.submission.findMany({
      where: { clientSubmissionId: { in: ["demo-sub-1", "demo-sub-2", "demo-sub-3", "demo-sub-4"] } },
      select: { clientSubmissionId: true, storageKey: true },
    });
    expect(files).toHaveLength(4);
    for (const file of files) {
      expect(file.storageKey).toBe(`private/demo/submissions/${file.clientSubmissionId}.jpg`);
    }
  });

  it("prints the backfill counts for this test database", async () => {
    const rows = await prisma.$queryRaw<Array<{ label: string; count: bigint }>>`
      SELECT 'sections' AS label, count(*)::bigint AS count FROM "sections"
      UNION ALL SELECT 'offerings', count(*)::bigint FROM "course_offerings"
      UNION ALL SELECT 'section_teachers', count(*)::bigint FROM "section_teachers"
      UNION ALL SELECT 'offering_teachers', count(*)::bigint FROM "offering_teachers"
      UNION ALL SELECT 'enrollments', count(*)::bigint FROM "enrollments"
      UNION ALL SELECT 'learners', count(*)::bigint FROM "learner_profiles"
      UNION ALL SELECT 'sessions', count(*)::bigint FROM "class_sessions"
      UNION ALL SELECT 'sessions_with_offering', count(*)::bigint FROM "class_sessions" WHERE "offeringId" IS NOT NULL
      UNION ALL SELECT 'assignments', count(*)::bigint FROM "assignments"
      UNION ALL SELECT 'assignments_with_offering', count(*)::bigint FROM "assignments" WHERE "offeringId" IS NOT NULL
      UNION ALL SELECT 'notes', count(*)::bigint FROM "progress_notes"
      UNION ALL SELECT 'notes_with_offering', count(*)::bigint FROM "progress_notes" WHERE "offeringId" IS NOT NULL
      UNION ALL SELECT 'handoffs', count(*)::bigint FROM "handoff_reports"
      UNION ALL SELECT 'handoffs_with_offering', count(*)::bigint FROM "handoff_reports" WHERE "offeringId" IS NOT NULL
      UNION ALL SELECT 'resources', count(*)::bigint FROM "resources"
      UNION ALL SELECT 'resources_with_offering', count(*)::bigint FROM "resources" WHERE "offeringId" IS NOT NULL
      UNION ALL SELECT 'resources_course_wide', count(*)::bigint FROM "resources" WHERE "offeringId" IS NULL
      UNION ALL SELECT 'attendance', count(*)::bigint FROM "attendance_records"
      UNION ALL SELECT 'attendance_corrections', count(*)::bigint FROM "attendance_records" WHERE "correctsRecordId" IS NOT NULL
      UNION ALL SELECT 'grades', count(*)::bigint FROM "grade_entries"
      UNION ALL SELECT 'grade_versions', count(*)::bigint FROM "grade_entry_versions"
      UNION ALL SELECT 'submissions', count(*)::bigint FROM "submissions"
      UNION ALL SELECT 'audits', count(*)::bigint FROM "audit_logs"
    `;
    const counts = Object.fromEntries(rows.map((row) => [row.label, Number(row.count)]));
    console.log(`BACKFILL_COUNTS ${JSON.stringify(counts)}`);
    const demoSections = await prisma.section.count({ where: { center: { code: "DEMO" } } });
    const demoOfferings = await prisma.courseOffering.count({
      where: { section: { center: { code: "DEMO" } } },
    });
    expect(demoOfferings).toBe(demoSections);
    expect(counts.offering_teachers).toBe(counts.section_teachers);
    expect(counts.sessions_with_offering).toBe(counts.sessions);
    expect(counts.assignments_with_offering).toBe(counts.assignments);
    expect(counts.notes_with_offering).toBe(counts.notes);
    expect(counts.handoffs_with_offering).toBe(counts.handoffs);
  });

  it("still lets the current section writer omit the centre, and refuses a guessed offering", async () => {
    const course = await prisma.course.findFirstOrThrow({
      where: { code: "ENG-NUM", center: { code: "DEMO" } },
      select: { id: true, centerId: true },
    });
    const teacher = await prisma.user.findFirstOrThrow({
      where: { email: "teacher.one@demo.invalid" },
      select: { id: true },
    });
    const name = `Expand trigger ${crypto.randomUUID().slice(0, 8)}`;

    await expect(
      prisma.$transaction(async (tx) => {
        const created = await tx.section.create({
          data: { courseId: course.id, name },
          select: { id: true, centerId: true, courseId: true },
        });
        expect(created.centerId).toBe(course.centerId);
        expect(created.courseId).toBe(course.id);
        const offering = await tx.courseOffering.findFirstOrThrow({
          where: { sectionId: created.id },
          select: { id: true, courseId: true, legacySectionId: true, active: true },
        });
        expect(offering.courseId).toBe(course.id);
        expect(offering.legacySectionId).toBe(created.id);
        expect(offering.active).toBe(true);
        await tx.sectionTeacher.create({
          data: {
            sectionId: created.id,
            teacherId: teacher.id,
            startsOn: new Date("2026-09-01T12:00:00.000Z"),
            endsOn: null,
          },
        });
        expect(await tx.offeringTeacher.count({ where: { offeringId: offering.id } })).toBe(1);
        const meeting = await tx.classSession.create({
          data: {
            sectionId: created.id,
            title: "Expand trigger meeting",
            startsAt: new Date("2099-03-02T09:00:00.000Z"),
            endsAt: new Date("2099-03-02T10:00:00.000Z"),
            deliveryMode: "IN_PERSON",
          },
          select: { offeringId: true },
        });
        expect(meeting.offeringId).toBe(offering.id);
        throw new Error("rollback expand trigger check");
      }),
    ).rejects.toThrow(/rollback expand trigger check/);
    expect(await prisma.section.findFirst({ where: { name } })).toBeNull();

    await expect(
      prisma.$transaction(async (tx) => {
        const morning = await tx.section.findFirstOrThrow({
          where: { name: "Morning Group", course: { code: "ENG-NUM", center: { code: "DEMO" } } },
          select: { id: true, centerId: true },
        });
        const other = await tx.center.create({
          data: { name: "Expand other centre", code: `EXP${crypto.randomUUID().slice(0, 8)}`, timezone: "UTC" },
          select: { id: true },
        });
        const otherCourse = await tx.course.create({
          data: {
            centerId: other.id,
            title: "Other centre subject",
            code: "OTH",
            academicYear: 2097,
            semester: "SEMESTER_1",
          },
          select: { id: true },
        });
        await tx.courseOffering.create({
          data: { sectionId: morning.id, courseId: otherCourse.id, active: true },
        });
      }),
    ).rejects.toThrow(/same centre/);

    const morning = await prisma.section.findFirstOrThrow({
      where: { name: "Morning Group", course: { code: "ENG-NUM", center: { code: "DEMO" } } },
      select: { id: true, courseId: true },
    });
    await expect(
      prisma.courseOffering.create({
        data: { sectionId: morning.id, courseId: morning.courseId ?? "", active: true },
      }),
    ).rejects.toThrow();
    expect(
      await prisma.courseOffering.count({
        where: { sectionId: morning.id, courseId: morning.courseId ?? "" },
      }),
    ).toBe(1);

    await expect(
      prisma.$transaction(async (tx) => {
        const extra = await tx.course.create({
          data: {
            centerId: course.centerId,
            title: "Expand second subject",
            code: `EX${crypto.randomUUID().slice(0, 6)}`,
            academicYear: 2098,
            semester: "SEMESTER_2",
          },
          select: { id: true },
        });
        await tx.courseOffering.create({
          data: { sectionId: morning.id, courseId: extra.id, active: true, legacySectionId: null },
        });
        await tx.classSession.create({
          data: {
            sectionId: morning.id,
            title: "Ambiguous meeting",
            startsAt: new Date("2099-04-06T09:00:00.000Z"),
            endsAt: new Date("2099-04-06T10:00:00.000Z"),
            deliveryMode: "IN_PERSON",
          },
        });
      }),
    ).rejects.toThrow(/ambiguous/);
    expect(await prisma.courseOffering.count({ where: { sectionId: morning.id } })).toBe(1);

    const shared = await prisma.resource.findFirstOrThrow({
      where: { title: "Demo textbook link", course: { code: "ENG-NUM", center: { code: "DEMO" } } },
      select: { id: true, offeringId: true },
    });
    const morningOffering = await prisma.courseOffering.findFirstOrThrow({
      where: { sectionId: morning.id },
      select: { id: true },
    });
    await expect(
      prisma.resource.update({
        where: { id: shared.id },
        data: { offeringId: morningOffering.id },
      }),
    ).rejects.toThrow(/course-wide/);
    expect((await prisma.resource.findUniqueOrThrow({ where: { id: shared.id } })).offeringId).toBeNull();
  });

  it("keeps attendance append-only after the expand", async () => {
    const sample = await prisma.attendanceRecord.findFirstOrThrow({
      where: { clientEventId: "demo-att-morning-2-4-correction" },
    });
    await expect(
      prisma.$transaction(async (tx) => {
        const created = await tx.attendanceRecord.create({
          data: {
            id: "00000000-0000-4000-8000-00000000ab01",
            clientEventId: "offering-expand-attendance-update",
            learnerId: sample.learnerId,
            sessionId: sample.sessionId,
            status: "PRESENT",
            reasonCode: null,
            deviceId: sample.deviceId,
            recordedById: sample.recordedById,
            recordedAt: sample.recordedAt,
            syncedAt: sample.syncedAt,
            createdOffline: true,
          },
        });
        await tx.attendanceRecord.update({
          where: { id: created.id },
          data: { status: "LATE" },
        });
      }),
    ).rejects.toThrow(/append-only/);
    expect(
      await prisma.attendanceRecord.count({
        where: { clientEventId: "offering-expand-attendance-update" },
      }),
    ).toBe(0);
  });

  it("lets a new learner group start with no course and no offering", async () => {
    const center = await prisma.center.findFirstOrThrow({ where: { code: "DEMO" }, select: { id: true } });
    const name = `No course ${crypto.randomUUID().slice(0, 8)}`;
    await expect(
      prisma.$transaction(async (tx) => {
        const created = await tx.section.create({
          data: { centerId: center.id, name, courseId: null },
          select: { id: true, courseId: true, centerId: true },
        });
        expect(created.courseId).toBeNull();
        expect(created.centerId).toBe(center.id);
        expect(await tx.courseOffering.count({ where: { sectionId: created.id } })).toBe(0);
        throw new Error("rollback empty group");
      }),
    ).rejects.toThrow(/rollback empty group/);
    expect(await prisma.section.findFirst({ where: { name } })).toBeNull();
  });
});
