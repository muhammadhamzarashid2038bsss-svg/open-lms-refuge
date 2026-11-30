import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "../lib/auth/permissions";
import { loadActor } from "../lib/auth/load-actor";
import { createTimetableSession, updateTimetableSession } from "../lib/data/timetable";
import { prisma } from "../lib/db";
import { assertConnectedTestDatabase } from "../lib/test-db/connect";
import type { TimetableInput } from "../lib/lms/timetable";

const assignmentNow = new Date("2026-11-06T12:00:00.000Z");
const prefix = "Timetable race";

afterAll(async () => {
  try {
    await assertConnectedTestDatabase();
    await prisma.classSession.deleteMany({ where: { title: { startsWith: prefix } } });
  } finally {
    await prisma.$disconnect();
  }
});

async function actorByEmail(email: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
  const actor = await loadActor(user.id, assignmentNow);
  if (!actor) throw new Error(`missing actor ${email}`);
  return actor;
}

function input(overrides: Partial<TimetableInput> = {}): TimetableInput {
  return {
    title: `${prefix} class`,
    weekday: "MONDAY",
    startTime: "09:00",
    endTime: "10:00",
    weekOf: "2029-01-01",
    deliveryMode: "IN_PERSON",
    meetingUrl: null,
    linkedResourceId: null,
    ...overrides,
  };
}

async function clearRaceSessions() {
  await assertConnectedTestDatabase();
  await prisma.classSession.deleteMany({ where: { title: { startsWith: prefix } } });
}

async function activeClashes(sectionId: string): Promise<number> {
  const rows = await prisma.classSession.findMany({
    where: { sectionId, status: { not: "CANCELLED" }, title: { startsWith: prefix } },
    select: { startsAt: true, endsAt: true },
  });
  let clashes = 0;
  for (let left = 0; left < rows.length; left += 1) {
    for (let right = left + 1; right < rows.length; right += 1) {
      const a = rows[left];
      const b = rows[right];
      if (!a || !b) continue;
      if (a.startsAt < b.endsAt && a.endsAt > b.startsAt) clashes += 1;
    }
  }
  return clashes;
}

describe("timetable concurrency", () => {
  let morningId = "";
  let afternoonId = "";
  let teacherOne: Actor;
  let teacherTwo: Actor;

  beforeAll(async () => {
    await clearRaceSessions();
    morningId = (
      await prisma.section.findFirstOrThrow({
        where: { name: "Morning Group", course: { center: { code: "DEMO" } } },
        select: { id: true },
      })
    ).id;
    afternoonId = (
      await prisma.section.findFirstOrThrow({
        where: { name: "Afternoon Group", course: { center: { code: "DEMO" } } },
        select: { id: true },
      })
    ).id;
    teacherOne = await actorByEmail("teacher.one@demo.invalid");
    teacherTwo = await actorByEmail("teacher.two@demo.invalid");
  });

  it("lets one of two simultaneous overlapping creates succeed", async () => {
    await clearRaceSessions();
    const weekOf = "2029-01-08";
    const [left, right] = await Promise.all([
      createTimetableSession(teacherOne, morningId, input({ title: `${prefix} overlap a`, weekOf, startTime: "09:00", endTime: "10:00" })),
      createTimetableSession(teacherOne, morningId, input({ title: `${prefix} overlap b`, weekOf, startTime: "09:30", endTime: "10:30" })),
    ]);
    expect([left, right].filter((result) => result.ok)).toHaveLength(1);
    expect([left, right].filter((result) => !result.ok)).toHaveLength(1);
    expect(await prisma.classSession.count({ where: { title: { in: [`${prefix} overlap a`, `${prefix} overlap b`] } } })).toBe(1);
    expect(await activeClashes(morningId)).toBe(0);
  });

  it("saves two simultaneous classes in one section when the times do not overlap", async () => {
    await clearRaceSessions();
    const weekOf = "2029-01-15";
    const [left, right] = await Promise.all([
      createTimetableSession(teacherOne, morningId, input({ title: `${prefix} early`, weekOf, startTime: "09:00", endTime: "10:00" })),
      createTimetableSession(teacherOne, morningId, input({ title: `${prefix} later`, weekOf, startTime: "11:00", endTime: "12:00" })),
    ]);
    expect(left.ok).toBe(true);
    expect(right.ok).toBe(true);
    expect(await activeClashes(morningId)).toBe(0);
  });

  it("allows two sections, and two teachers, to meet at the same time", async () => {
    await clearRaceSessions();
    const weekOf = "2029-01-22";
    const [morning, afternoon] = await Promise.all([
      createTimetableSession(
        teacherOne,
        morningId,
        input({ title: `${prefix} morning same clock`, weekOf, startTime: "09:00", endTime: "10:00" }),
      ),
      createTimetableSession(
        teacherTwo,
        afternoonId,
        input({ title: `${prefix} afternoon same clock`, weekOf, startTime: "09:00", endTime: "10:00" }),
      ),
    ]);
    expect(morning.ok).toBe(true);
    expect(afternoon.ok).toBe(true);
  });

  it("rejects an edit that moves a class onto a time already taken", async () => {
    await clearRaceSessions();
    const weekOf = "2029-02-05";
    const kept = await createTimetableSession(
      teacherOne,
      morningId,
      input({ title: `${prefix} kept`, weekOf, startTime: "09:00", endTime: "10:00" }),
    );
    const movable = await createTimetableSession(
      teacherOne,
      morningId,
      input({ title: `${prefix} movable`, weekOf, startTime: "11:00", endTime: "12:00" }),
    );
    expect(kept.ok && movable.ok).toBe(true);
    if (!kept.ok || !movable.ok) return;
    const moved = await updateTimetableSession(teacherOne, morningId, movable.sessionId, input({ title: `${prefix} movable`, weekOf, startTime: "09:30", endTime: "10:30" }));
    expect(moved).toMatchObject({
      ok: false,
      message: "This time overlaps another class in this section. Pick a different time.",
    });
    const stored = await prisma.classSession.findUniqueOrThrow({ where: { id: movable.sessionId }, select: { startsAt: true, endsAt: true } });
    expect(stored.endsAt.getTime() - stored.startsAt.getTime()).toBe(60 * 60 * 1000);
    expect(await activeClashes(morningId)).toBe(0);
  });

  it("keeps one active class when a move and a create claim the same time together", async () => {
    await clearRaceSessions();
    const weekOf = "2029-02-12";
    const parked = await createTimetableSession(
      teacherOne,
      morningId,
      input({ title: `${prefix} parked`, weekOf, startTime: "14:00", endTime: "15:00" }),
    );
    expect(parked.ok).toBe(true);
    if (!parked.ok) return;
    const [moved, created] = await Promise.all([
      updateTimetableSession(
        teacherOne,
        morningId,
        parked.sessionId,
        input({ title: `${prefix} parked`, weekOf, startTime: "09:00", endTime: "10:00" }),
      ),
      createTimetableSession(teacherOne, morningId, input({ title: `${prefix} newcomer`, weekOf, startTime: "09:00", endTime: "10:00" })),
    ]);
    expect([moved, created].filter((result) => result.ok)).toHaveLength(1);
    expect(await activeClashes(morningId)).toBe(0);
  });

  it("rejects restoring a cancelled class onto a time that is already taken", async () => {
    await clearRaceSessions();
    const weekOf = "2029-02-19";
    const occupied = await createTimetableSession(
      teacherOne,
      morningId,
      input({ title: `${prefix} occupied`, weekOf, startTime: "09:00", endTime: "10:00" }),
    );
    const quiet = await createTimetableSession(
      teacherOne,
      morningId,
      input({ title: `${prefix} quiet`, weekOf, startTime: "15:00", endTime: "16:00" }),
    );
    expect(occupied.ok && quiet.ok).toBe(true);
    if (!occupied.ok || !quiet.ok) return;
    const cancelled = await updateTimetableSession(
      teacherOne,
      morningId,
      quiet.sessionId,
      { ...input({ title: `${prefix} quiet`, weekOf, startTime: "15:00", endTime: "16:00" }), status: "CANCELLED" },
    );
    expect(cancelled.ok).toBe(true);
    const restored = await updateTimetableSession(
      teacherOne,
      morningId,
      quiet.sessionId,
      { ...input({ title: `${prefix} quiet`, weekOf, startTime: "09:00", endTime: "10:00" }), status: "SCHEDULED" },
    );
    expect(restored).toMatchObject({
      ok: false,
      message: "This time overlaps another class in this section. Pick a different time.",
    });
    const row = await prisma.classSession.findUniqueOrThrow({ where: { id: quiet.sessionId }, select: { status: true } });
    expect(row.status).toBe("CANCELLED");
  });

  it("lets a new class use a time that only a cancelled class still occupies", async () => {
    await clearRaceSessions();
    const weekOf = "2029-02-26";
    const first = await createTimetableSession(
      teacherOne,
      morningId,
      input({ title: `${prefix} to cancel`, weekOf, startTime: "09:00", endTime: "10:00" }),
    );
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const cancelled = await updateTimetableSession(
      teacherOne,
      morningId,
      first.sessionId,
      { ...input({ title: `${prefix} to cancel`, weekOf, startTime: "09:00", endTime: "10:00" }), status: "CANCELLED" },
    );
    expect(cancelled.ok).toBe(true);
    const replacement = await createTimetableSession(
      teacherOne,
      morningId,
      input({ title: `${prefix} replacement`, weekOf, startTime: "09:00", endTime: "10:00" }),
    );
    expect(replacement.ok).toBe(true);
    expect(await activeClashes(morningId)).toBe(0);
  });

  it("allows a class that starts when the previous one ends, and the same clock on another date", async () => {
    await clearRaceSessions();
    const weekOf = "2029-03-05";
    const first = await createTimetableSession(
      teacherOne,
      morningId,
      input({ title: `${prefix} first hour`, weekOf, startTime: "09:00", endTime: "10:00" }),
    );
    const next = await createTimetableSession(
      teacherOne,
      morningId,
      input({ title: `${prefix} second hour`, weekOf, startTime: "10:00", endTime: "11:00" }),
    );
    const otherWeek = await createTimetableSession(
      teacherOne,
      morningId,
      input({ title: `${prefix} other week`, weekOf: "2029-03-12", startTime: "09:00", endTime: "10:00" }),
    );
    expect(first.ok).toBe(true);
    expect(next.ok).toBe(true);
    expect(otherWeek.ok).toBe(true);
    expect(await activeClashes(morningId)).toBe(0);
  });

  it("keeps a class cancelled when a plain edit is saved at the same time", async () => {
    const weeks = ["2029-06-04", "2029-06-11", "2029-06-18", "2029-06-25", "2029-07-02"];
    for (const weekOf of weeks) {
      await clearRaceSessions();
      const created = await createTimetableSession(
        teacherOne,
        morningId,
        input({ title: `${prefix} live`, weekOf, startTime: "09:00", endTime: "10:00" }),
      );
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      const [cancelled, edited] = await Promise.all([
        updateTimetableSession(teacherOne, morningId, created.sessionId, {
          ...input({ title: `${prefix} live`, weekOf, startTime: "09:00", endTime: "10:00" }),
          status: "CANCELLED",
        }),
        updateTimetableSession(
          teacherOne,
          morningId,
          created.sessionId,
          input({ title: `${prefix} moved`, weekOf, startTime: "13:00", endTime: "14:00" }),
        ),
      ]);
      expect(cancelled.ok).toBe(true);
      expect(edited.ok).toBe(true);
      const row = await prisma.classSession.findUniqueOrThrow({
        where: { id: created.sessionId },
        select: { status: true },
      });
      expect(row.status).toBe("CANCELLED");
    }
  });

  it("ends with no overlapping active class when a cancel and a new booking race", async () => {
    const weeks = ["2029-07-09", "2029-07-16", "2029-07-23", "2029-07-30"];
    for (const weekOf of weeks) {
      await clearRaceSessions();
      const created = await createTimetableSession(
        teacherOne,
        morningId,
        input({ title: `${prefix} outgoing`, weekOf, startTime: "09:00", endTime: "10:00" }),
      );
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      const [cancelled, booked] = await Promise.all([
        updateTimetableSession(teacherOne, morningId, created.sessionId, {
          ...input({ title: `${prefix} outgoing`, weekOf, startTime: "09:00", endTime: "10:00" }),
          status: "CANCELLED",
        }),
        createTimetableSession(
          teacherOne,
          morningId,
          input({ title: `${prefix} incoming`, weekOf, startTime: "09:00", endTime: "10:00" }),
        ),
      ]);
      expect(cancelled.ok).toBe(true);
      const row = await prisma.classSession.findUniqueOrThrow({
        where: { id: created.sessionId },
        select: { status: true },
      });
      expect(row.status).toBe("CANCELLED");
      const active = await prisma.classSession.count({
        where: { sectionId: morningId, status: { not: "CANCELLED" }, title: { startsWith: prefix } },
      });
      expect(booked.ok ? active : 0).toBe(booked.ok ? 1 : 0);
      expect(active).toBeLessThanOrEqual(1);
      expect(await activeClashes(morningId)).toBe(0);
    }
  });

  it("holds the section lock until the transaction ends", async () => {
    const probe = "timetable-lock-probe";
    let markHeld: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      markHeld = resolve;
    });
    let release: () => void = () => {};
    const finished = new Promise<void>((resolve) => {
      release = resolve;
    });
    const holder = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT 1 AS locked
        FROM (SELECT pg_advisory_xact_lock(hashtextextended(${probe}, 0::bigint))) AS acquired
      `;
      markHeld();
      await finished;
    });
    try {
      await held;
      const during = await prisma.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_xact_lock(hashtextextended(${probe}, 0::bigint)) AS locked
      `;
      expect(during[0]?.locked).toBe(false);
    } finally {
      release();
    }
    await holder;
    const after = await prisma.$queryRaw<Array<{ locked: boolean }>>`
      SELECT pg_try_advisory_xact_lock(hashtextextended(${probe}, 0::bigint)) AS locked
    `;
    expect(after[0]?.locked).toBe(true);
  });
});
