import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadActor } from "../lib/auth/load-actor";
import type { Actor } from "../lib/auth/permissions";
import { acceptSyncBatch, OFFLINE_PHONE_LABEL } from "../lib/data/sync-attendance";
import { prisma } from "../lib/db";
import { assertConnectedTestDatabase } from "../lib/test-db/connect";
import { WEB_KIOSK_DEVICE_LABEL } from "../lib/lms/attendance";
import { MAX_COMPRESSED_BYTES, MAX_UNCOMPRESSED_BYTES, type SyncWireEvent } from "../lib/sync/batch";

const holder = vi.hoisted(() => ({ userId: null as string | null }));

vi.mock("@/lib/auth/session", () => ({
  readSessionUserId: async () => holder.userId,
}));

import { GET as getHealth } from "../app/api/sync/health/route";
import { POST } from "../app/api/sync/route";

const recordedAt = "2026-11-09T01:02:00.000Z";
const laterRecordedAt = "2026-11-09T01:05:00.000Z";
const phoneIds = new Set<string>();

let morningId = "";
let sessionId = "";
let learnerId = "";
let outsiderLearnerId = "";
let teacherOne: Actor;
let teacherTwo: Actor;
let director: Actor;
let admin: Actor;
let learner: Actor;
let foreignCenterId = "";
let foreignSectionId = "";
let foreignSessionId = "";
let foreignDeviceId = "";

function event(clientEventId: string, learner: string, overrides: Partial<SyncWireEvent> = {}): SyncWireEvent {
  return {
    clientEventId,
    sectionId: morningId,
    classSessionId: sessionId,
    learnerId: learner,
    status: "PRESENT",
    reasonCode: null,
    recordedAt,
    sequence: 1,
    correctsClientEventId: null,
    correctsServerEventId: null,
    ...overrides,
  };
}

function envelope(localDeviceId: string, events: SyncWireEvent[]) {
  return { version: 1 as const, localDeviceId, events };
}

function phone(): string {
  const id = crypto.randomUUID();
  phoneIds.add(id);
  return id;
}

async function post(body: BodyInit, headers: HeadersInit = { "content-type": "application/json" }) {
  return POST(new Request("http://local.test/api/sync", { method: "POST", headers, body }));
}

async function postJson(payload: unknown) {
  return post(JSON.stringify(payload));
}

function gzipBody(payload: unknown) {
  return gzipSync(Buffer.from(JSON.stringify(payload)));
}

async function rows(clientEventId: string) {
  return prisma.attendanceRecord.findMany({
    where: { clientEventId },
    select: {
      id: true,
      status: true,
      reasonCode: true,
      learnerId: true,
      sessionId: true,
      recordedById: true,
      recordedAt: true,
      syncedAt: true,
      createdOffline: true,
      deviceId: true,
      correctsRecordId: true,
      receiptOrder: true,
    },
  });
}

async function actorByEmail(email: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
  const actor = await loadActor(user.id);
  if (!actor) throw new Error(`missing actor ${email}`);
  return actor;
}

async function removeOurs() {
  await assertConnectedTestDatabase();
  await prisma.user.deleteMany({ where: { email: "sync-test-off@demo.invalid" } });
  await prisma.jsonSyncItem.deleteMany({ where: { clientMutationId: { startsWith: "sync-test-" } } });
  const ids = [...phoneIds];
  if (ids.length > 0) {
    await prisma.jsonSyncItem.deleteMany({ where: { deviceId: { in: ids } } });
    await prisma.jsonSyncBatch.deleteMany({ where: { deviceId: { in: ids } } });
  }
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.allow_demo_reset', 'on', true)`;
    await tx.attendanceRecord.deleteMany({ where: { clientEventId: { startsWith: "sync-test-" } } });
    if (ids.length > 0) await tx.attendanceRecord.deleteMany({ where: { deviceId: { in: ids } } });
  });
  if (ids.length > 0) {
    const devices = await prisma.device.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        _count: { select: { attendanceRecords: true, jsonSyncBatches: true, jsonSyncItems: true } },
      },
    });
    const free = devices
      .filter((device) => device._count.attendanceRecords === 0 && device._count.jsonSyncBatches === 0 && device._count.jsonSyncItems === 0)
      .map((device) => device.id);
    if (free.length > 0) await prisma.device.deleteMany({ where: { id: { in: free } } });
  }

  const center = await prisma.center.findUnique({ where: { code: "SYNC-TEST-DAY8" }, select: { id: true } });
  if (!center) return;
  const courses = await prisma.course.findMany({ where: { centerId: center.id }, select: { id: true } });
  const courseIds = courses.map((course) => course.id);
  const sections = await prisma.section.findMany({ where: { courseId: { in: courseIds } }, select: { id: true } });
  const sectionIds = sections.map((section) => section.id);
  if (sectionIds.length > 0) await prisma.classSession.deleteMany({ where: { sectionId: { in: sectionIds } } });
  if (sectionIds.length > 0) await prisma.section.deleteMany({ where: { id: { in: sectionIds } } });
  if (courseIds.length > 0) await prisma.course.deleteMany({ where: { id: { in: courseIds } } });
  const foreignDevices = await prisma.device.findMany({ where: { centerId: center.id }, select: { id: true } });
  const foreignIds = foreignDevices.map((device) => device.id);
  if (foreignIds.length > 0) {
    await prisma.jsonSyncItem.deleteMany({ where: { deviceId: { in: foreignIds } } });
    await prisma.jsonSyncBatch.deleteMany({ where: { deviceId: { in: foreignIds } } });
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.allow_demo_reset', 'on', true)`;
      await tx.attendanceRecord.deleteMany({ where: { deviceId: { in: foreignIds } } });
    });
    await prisma.device.deleteMany({ where: { id: { in: foreignIds } } });
  }
  await prisma.user.deleteMany({ where: { centerId: center.id } });
  await prisma.center.delete({ where: { id: center.id } });
}

describe("sync server", () => {
  beforeAll(async () => {
    await removeOurs();
    morningId = (
      await prisma.section.findFirstOrThrow({
        where: { name: "Morning Group", course: { center: { code: "DEMO" } } },
        select: { id: true },
      })
    ).id;
    const afternoonId = (
      await prisma.section.findFirstOrThrow({
        where: { name: "Afternoon Group", course: { center: { code: "DEMO" } } },
        select: { id: true },
      })
    ).id;
    sessionId = (
      await prisma.classSession.findFirstOrThrow({
        where: { sectionId: morningId },
        select: { id: true },
      })
    ).id;
    const morningLearners = await prisma.enrollment.findMany({
      where: { sectionId: morningId, status: "ACTIVE" },
      select: { learnerId: true },
    });
    const morningLearnerIds = new Set(morningLearners.map((row) => row.learnerId));
    learnerId = morningLearners[0]?.learnerId ?? "";
    const afternoon = await prisma.enrollment.findMany({
      where: { sectionId: afternoonId, status: "ACTIVE" },
      select: { learnerId: true },
    });
    outsiderLearnerId = afternoon.find((row) => !morningLearnerIds.has(row.learnerId))?.learnerId ?? "";
    if (!learnerId || !outsiderLearnerId) throw new Error("missing learners for sync tests");
    teacherOne = await actorByEmail("teacher.one@demo.invalid");
    teacherTwo = await actorByEmail("teacher.two@demo.invalid");
    director = await actorByEmail("director@demo.invalid");
    admin = await actorByEmail("admin@demo.invalid");
    const learnerUser = await prisma.learnerProfile.findFirstOrThrow({
      where: { learnerCode: "LNR-0001", center: { code: "DEMO" } },
      select: { userId: true },
    });
    const loadedLearner = await loadActor(learnerUser.userId);
    if (!loadedLearner) throw new Error("missing learner");
    learner = loadedLearner;

    const center = await prisma.center.create({
      data: { name: "Sync test center", code: "SYNC-TEST-DAY8", timezone: "UTC" },
      select: { id: true },
    });
    foreignCenterId = center.id;
    const course = await prisma.course.create({
      data: { centerId: center.id, title: "Sync test course", code: "SYNC-TEST", academicYear: 2099, semester: "SEMESTER_1" },
      select: { id: true },
    });
    const section = await prisma.section.create({
      data: { courseId: course.id, name: "Sync test group" },
      select: { id: true },
    });
    foreignSectionId = section.id;
    const session = await prisma.classSession.create({
      data: {
        sectionId: section.id,
        title: "Sync test session",
        startsAt: new Date("2099-01-04T09:00:00.000Z"),
        endsAt: new Date("2099-01-04T10:00:00.000Z"),
        deliveryMode: "IN_PERSON",
        status: "SCHEDULED",
      },
      select: { id: true },
    });
    foreignSessionId = session.id;
    foreignDeviceId = crypto.randomUUID();
    phoneIds.add(foreignDeviceId);
    await prisma.device.create({ data: { id: foreignDeviceId, centerId: center.id, label: OFFLINE_PHONE_LABEL } });
  });

  // A failed cleanup used to skip the disconnect and leave the only connection
  // open. The local database does not close idle connections on its own.
  afterAll(async () => {
    try {
      await removeOurs();
    } finally {
      await prisma.$disconnect();
    }
  });

  it("returns 401 JSON for a health check with no session", async () => {
    holder.userId = null;
    const response = await getHealth();
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "unauthorized" });
  });

  it("returns 200 JSON for a health check with a real session account", async () => {
    holder.userId = teacherOne.id;
    const response = await getHealth();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body).toEqual({ status: "ok" });
    expect(JSON.stringify(body)).not.toContain("teacher.one");
    expect(JSON.stringify(body)).not.toContain(teacherOne.centerId);
  });

  it("returns 403 when the signed-in account is switched off", async () => {
    // A switched-off staff account must record when it was switched off, and the
    // staff sign-in columns cannot be empty. This hash is not a password.
    const disabled = await prisma.user.create({
      data: {
        centerId: foreignCenterId,
        role: "TEACHER",
        email: "sync-test-off@demo.invalid",
        passwordHash: "sync-test-not-a-password",
        active: false,
        deactivatedAt: new Date("2026-11-09T00:00:00.000Z"),
      },
      select: { id: true },
    });
    try {
      holder.userId = disabled.id;
      const response = await getHealth();
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ status: "unauthorized" });
    } finally {
      await assertConnectedTestDatabase();
      await prisma.user.deleteMany({ where: { id: disabled.id } });
    }
  });

  it("returns 401 for a sync upload with no session and writes nothing", async () => {
    holder.userId = null;
    const id = phone();
    const before = await prisma.attendanceRecord.count({ where: { clientEventId: { startsWith: "sync-test-" } } });
    const response = await postJson(envelope(id, [event("sync-test-anon", learnerId)]));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ status: "unauthorized" });
    expect(await prisma.device.findUnique({ where: { id } })).toBeNull();
    expect(await prisma.attendanceRecord.count({ where: { clientEventId: { startsWith: "sync-test-" } } })).toBe(before);
  });

  it("refuses a sync upload from another site and accepts this site", async () => {
    holder.userId = teacherOne.id;
    const foreign = phone();
    const before = await prisma.attendanceRecord.count({ where: { clientEventId: { startsWith: "sync-test-" } } });
    const refused = await post(JSON.stringify(envelope(foreign, [event("sync-test-origin", learnerId)])), {
      "content-type": "application/json",
      origin: "https://evil.example",
    });
    expect(refused.status).toBe(403);
    expect(await prisma.device.findUnique({ where: { id: foreign } })).toBeNull();
    expect(await prisma.attendanceRecord.count({ where: { clientEventId: { startsWith: "sync-test-" } } })).toBe(before);

    const id = phone();
    const allowed = await post(JSON.stringify(envelope(id, [event("sync-test-same-origin", learnerId)])), {
      "content-type": "application/json",
      origin: "http://local.test",
    });
    expect(allowed.status).toBe(200);
    expect(await rows("sync-test-same-origin")).toHaveLength(1);
  });

  it("stores a gzip upload for the signed-in teacher and registers that phone", async () => {
    holder.userId = teacherOne.id;
    const id = phone();
    const kioskBefore = await prisma.device.findMany({
      where: { label: WEB_KIOSK_DEVICE_LABEL },
      select: { id: true, label: true, lastSeenAt: true },
      orderBy: { id: "asc" },
    });
    const response = await post(gzipBody(envelope(id, [event("sync-test-valid", learnerId, { status: "ABSENT", reasonCode: "ILLNESS" })])), {
      "content-type": "application/json",
      "content-encoding": "gzip",
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = (await response.json()) as { results: { clientEventId: string; outcome: string }[] };
    expect(body.results).toEqual([{ clientEventId: "sync-test-valid", outcome: "accepted" }]);
    expect(JSON.stringify(body)).not.toContain(teacherOne.id);
    const stored = await rows("sync-test-valid");
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      status: "ABSENT",
      reasonCode: "ILLNESS",
      recordedById: teacherOne.id,
      createdOffline: true,
      deviceId: id,
    });
    const device = await prisma.device.findUniqueOrThrow({
      where: { id },
      select: { centerId: true, label: true, registeredById: true },
    });
    expect(device).toEqual({ centerId: teacherOne.centerId, label: OFFLINE_PHONE_LABEL, registeredById: teacherOne.id });
    const item = await prisma.jsonSyncItem.findFirstOrThrow({
      where: { clientMutationId: "sync-test-valid", deviceId: id },
      select: { status: true, entityId: true, entityType: true },
    });
    expect(item).toEqual({ status: "APPLIED", entityId: stored[0]?.id, entityType: "ATTENDANCE" });
    const kioskAfter = await prisma.device.findMany({
      where: { label: WEB_KIOSK_DEVICE_LABEL },
      select: { id: true, label: true, lastSeenAt: true },
      orderBy: { id: "asc" },
    });
    expect(kioskAfter).toEqual(kioskBefore);
  });

  it("returns already_accepted for the same mark and keeps the original timestamps", async () => {
    holder.userId = teacherOne.id;
    const original = await rows("sync-test-valid");
    const response = await postJson(
      envelope(original[0]?.deviceId ?? phone(), [
        event("sync-test-valid", learnerId, { status: "ABSENT", reasonCode: "ILLNESS", recordedAt: laterRecordedAt, sequence: 9 }),
      ]),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ results: [{ clientEventId: "sync-test-valid", outcome: "already_accepted" }] });
    const again = await rows("sync-test-valid");
    expect(again).toHaveLength(1);
    expect(again[0]?.recordedAt.toISOString()).toBe(original[0]?.recordedAt.toISOString());
    expect(again[0]?.syncedAt.toISOString()).toBe(original[0]?.syncedAt.toISOString());
    expect(again[0]?.status).toBe("ABSENT");
  });

  it("keeps one row when two identical uploads arrive together", async () => {
    holder.userId = teacherOne.id;
    const id = phone();
    const payload = envelope(id, [event("sync-test-race", learnerId)]);
    const [first, second] = await Promise.all([postJson(payload), postJson(payload)]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const outcomes = [
      ((await first.json()) as { results: { outcome: string }[] }).results[0]?.outcome,
      ((await second.json()) as { results: { outcome: string }[] }).results[0]?.outcome,
    ].sort();
    expect(outcomes).toEqual(["accepted", "already_accepted"]);
    expect(await rows("sync-test-race")).toHaveLength(1);
  });

  it("rejects the same client event id when the mark conflicts and leaves the original row", async () => {
    holder.userId = teacherOne.id;
    const deviceId = (await rows("sync-test-valid"))[0]?.deviceId ?? phone();
    const response = await postJson(envelope(deviceId, [event("sync-test-valid", learnerId, { status: "PRESENT" })]));
    expect(await response.json()).toEqual({
      results: [{ clientEventId: "sync-test-valid", outcome: "rejected", code: "different_mark" }],
    });
    const stored = await rows("sync-test-valid");
    expect(stored).toHaveLength(1);
    expect(stored[0]?.status).toBe("ABSENT");
  });

  it("accepts a valid mark in a batch that also contains an invalid mark", async () => {
    holder.userId = teacherOne.id;
    const id = phone();
    const response = await postJson(
      envelope(id, [
        event("sync-test-partial-bad", "ffffffff-ffff-4fff-8fff-ffffffffffff"),
        event("sync-test-partial-good", learnerId, { sequence: 2 }),
      ]),
    );
    const body = (await response.json()) as { results: { clientEventId: string; outcome: string; code?: string }[] };
    expect(body.results).toEqual([
      { clientEventId: "sync-test-partial-bad", outcome: "rejected", code: "not_enrolled" },
      { clientEventId: "sync-test-partial-good", outcome: "accepted" },
    ]);
    expect(await rows("sync-test-partial-bad")).toHaveLength(0);
    expect(await rows("sync-test-partial-good")).toHaveLength(1);
  });

  it("rejects a class from another center", async () => {
    holder.userId = teacherOne.id;
    const id = phone();
    const response = await postJson(
      envelope(id, [
        event("sync-test-other-center", learnerId, { sectionId: foreignSectionId, classSessionId: foreignSessionId }),
      ]),
    );
    expect(await response.json()).toEqual({
      results: [{ clientEventId: "sync-test-other-center", outcome: "rejected", code: "wrong_center" }],
    });
    expect(await rows("sync-test-other-center")).toHaveLength(0);
  });

  it("rejects a learner who is not actively enrolled in the class", async () => {
    holder.userId = teacherOne.id;
    const response = await postJson(envelope(phone(), [event("sync-test-outsider", outsiderLearnerId)]));
    expect(await response.json()).toEqual({
      results: [{ clientEventId: "sync-test-outsider", outcome: "rejected", code: "not_enrolled" }],
    });
    expect(await rows("sync-test-outsider")).toHaveLength(0);
  });

  it("rejects an unassigned teacher and allows the director", async () => {
    holder.userId = teacherTwo.id;
    const denied = await postJson(envelope(phone(), [event("sync-test-unassigned", learnerId)]));
    expect(await denied.json()).toEqual({
      results: [{ clientEventId: "sync-test-unassigned", outcome: "rejected", code: "forbidden" }],
    });
    expect(await rows("sync-test-unassigned")).toHaveLength(0);

    holder.userId = director.id;
    const id = phone();
    const allowed = await postJson(envelope(id, [event("sync-test-director", learnerId, { sequence: 2 })]));
    expect(await allowed.json()).toEqual({ results: [{ clientEventId: "sync-test-director", outcome: "accepted" }] });
    expect((await rows("sync-test-director"))[0]).toMatchObject({ recordedById: director.id, deviceId: id });
  });

  it("does not let a learner or an admin upload attendance", async () => {
    const id = phone();
    holder.userId = learner.id;
    const learnerResponse = await postJson(envelope(id, [event("sync-test-learner", learnerId)]));
    expect(learnerResponse.status).toBe(403);
    holder.userId = admin.id;
    const adminResponse = await postJson(envelope(phone(), [event("sync-test-admin", learnerId)]));
    expect(adminResponse.status).toBe(403);
    expect(await prisma.device.findUnique({ where: { id } })).toBeNull();
    expect(await rows("sync-test-learner")).toHaveLength(0);
    expect(await rows("sync-test-admin")).toHaveLength(0);
  });

  it("does not let a client user id or center id replace the session", async () => {
    holder.userId = teacherOne.id;
    const id = phone();
    const response = await postJson({
      ...envelope(id, [event("sync-test-override", learnerId)]),
      userId: director.id,
      centerId: foreignCenterId,
    });
    expect(response.status).toBe(400);
    expect(await prisma.device.findUnique({ where: { id } })).toBeNull();
    expect(await rows("sync-test-override")).toHaveLength(0);
    expect((await rows("sync-test-valid"))[0]?.recordedById).toBe(teacherOne.id);
  });

  it("refuses a device id that already belongs to another center", async () => {
    holder.userId = teacherOne.id;
    const before = await prisma.device.findUniqueOrThrow({
      where: { id: foreignDeviceId },
      select: { centerId: true, lastSeenAt: true, label: true },
    });
    const response = await postJson(envelope(foreignDeviceId, [event("sync-test-foreign-phone", learnerId)]));
    expect(response.status).toBe(403);
    expect(await rows("sync-test-foreign-phone")).toHaveLength(0);
    const after = await prisma.device.findUniqueOrThrow({
      where: { id: foreignDeviceId },
      select: { centerId: true, lastSeenAt: true, label: true },
    });
    expect(after).toEqual(before);
  });

  it("rejects malformed JSON and malformed gzip without writing", async () => {
    holder.userId = teacherOne.id;
    const beforeDevices = await prisma.device.count({ where: { label: OFFLINE_PHONE_LABEL } });
    const beforeRows = await prisma.attendanceRecord.count({ where: { clientEventId: { startsWith: "sync-test-" } } });
    const json = await post("{");
    expect(json.status).toBe(400);
    const gzip = await post(Buffer.from("this is not gzip"), { "content-type": "application/json", "content-encoding": "gzip" });
    expect(gzip.status).toBe(400);
    const coded = await post(JSON.stringify(envelope(phone(), [event("sync-test-deflate", learnerId)])), {
      "content-type": "application/json",
      "content-encoding": "deflate",
    });
    expect(coded.status).toBe(415);
    expect(await prisma.device.count({ where: { label: OFFLINE_PHONE_LABEL } })).toBe(beforeDevices);
    expect(await prisma.attendanceRecord.count({ where: { clientEventId: { startsWith: "sync-test-" } } })).toBe(beforeRows);
    expect(await rows("sync-test-deflate")).toHaveLength(0);
  });

  it("rejects an oversized body and a gzip bomb without writing", async () => {
    holder.userId = teacherOne.id;
    const beforeDevices = await prisma.device.count({ where: { label: OFFLINE_PHONE_LABEL } });
    const beforeRows = await prisma.attendanceRecord.count({ where: { clientEventId: { startsWith: "sync-test-" } } });
    const oversized = await post(`{"pad":"${"a".repeat(MAX_UNCOMPRESSED_BYTES)}"}`);
    expect(oversized.status).toBe(413);
    const bomb = gzipSync(Buffer.alloc(MAX_UNCOMPRESSED_BYTES + 1024, 97));
    expect(bomb.byteLength).toBeLessThanOrEqual(MAX_COMPRESSED_BYTES);
    const expanded = await post(bomb, { "content-type": "application/json", "content-encoding": "gzip" });
    expect(expanded.status).toBe(413);
    const fatGzip = Buffer.alloc(MAX_COMPRESSED_BYTES + 1, 1);
    const tooFat = await post(fatGzip, { "content-type": "application/json", "content-encoding": "gzip" });
    expect(tooFat.status).toBe(413);
    expect(await prisma.device.count({ where: { label: OFFLINE_PHONE_LABEL } })).toBe(beforeDevices);
    expect(await prisma.attendanceRecord.count({ where: { clientEventId: { startsWith: "sync-test-" } } })).toBe(beforeRows);
  });

  it("keeps the stored mark when the sync bookkeeping note fails", async () => {
    const id = phone();
    const payload = envelope(id, [event("sync-test-book", learnerId)]);
    const failed = await acceptSyncBatch(teacherOne, payload, 80, async () => {
      throw new Error("bookkeeping failed");
    });
    expect(failed).toEqual({ status: 200, body: { results: [{ clientEventId: "sync-test-book", outcome: "accepted" }] } });
    const stored = await rows("sync-test-book");
    expect(stored).toHaveLength(1);
    expect(await prisma.jsonSyncItem.count({ where: { clientMutationId: "sync-test-book" } })).toBe(0);

    const again = await acceptSyncBatch(teacherOne, payload, 80);
    expect(again).toEqual({ status: 200, body: { results: [{ clientEventId: "sync-test-book", outcome: "already_accepted" }] } });
    const after = await rows("sync-test-book");
    expect(after).toHaveLength(1);
    expect(after[0]?.syncedAt.toISOString()).toBe(stored[0]?.syncedAt.toISOString());
    const item = await prisma.jsonSyncItem.findFirstOrThrow({
      where: { clientMutationId: "sync-test-book" },
      select: { status: true, entityId: true },
    });
    expect(item).toEqual({ status: "DUPLICATE", entityId: stored[0]?.id });
  });

  it("stores a correction after the earlier mark in the same batch and does not change that mark", async () => {
    holder.userId = teacherOne.id;
    const id = phone();
    const response = await postJson(
      envelope(id, [
        event("sync-test-correction", learnerId, { status: "LATE", sequence: 2, correctsClientEventId: "sync-test-original" }),
        event("sync-test-original", learnerId, { status: "ABSENT", reasonCode: "UNKNOWN", sequence: 1 }),
      ]),
    );
    const body = (await response.json()) as { results: { clientEventId: string; outcome: string }[] };
    expect(body.results.map((result) => result.outcome)).toEqual(["accepted", "accepted"]);
    const original = await rows("sync-test-original");
    const correction = await rows("sync-test-correction");
    expect(original).toHaveLength(1);
    expect(correction).toHaveLength(1);
    expect(original[0]?.status).toBe("ABSENT");
    expect(correction[0]?.status).toBe("LATE");
    expect(correction[0]?.correctsRecordId).toBe(original[0]?.id);
    expect(original[0]?.correctsRecordId).toBeNull();
    expect(original[0]?.receiptOrder).not.toBeNull();
    expect(correction[0]?.receiptOrder).not.toBeNull();
    if (!original[0]?.receiptOrder || !correction[0]?.receiptOrder) return;
    expect(correction[0].receiptOrder > original[0].receiptOrder).toBe(true);
  });

  it("links a correction to an original that was already synced", async () => {
    holder.userId = teacherOne.id;
    const id = phone();
    const first = await postJson(envelope(id, [event("sync-test-already", learnerId, { status: "ABSENT", reasonCode: "ILLNESS" })]));
    expect(first.status).toBe(200);
    const original = await rows("sync-test-already");
    const second = await postJson(
      envelope(id, [
        event("sync-test-already-fix", learnerId, {
          status: "PRESENT",
          sequence: 2,
          correctsClientEventId: "sync-test-already",
        }),
      ]),
    );
    expect(second.status).toBe(200);
    const correction = await rows("sync-test-already-fix");
    expect(correction[0]?.correctsRecordId).toBe(original[0]?.id);
    expect(original[0]?.status).toBe("ABSENT");
  });

  it("stores a server-id correction, a correction of that correction, and both sibling branches", async () => {
    holder.userId = teacherOne.id;
    const id = phone();
    const opened = await postJson(envelope(id, [event("sync-test-root", learnerId, { status: "ABSENT", reasonCode: "UNKNOWN" })]));
    expect(opened.status).toBe(200);
    const root = await rows("sync-test-root");
    const rootId = root[0]?.id;
    if (!rootId) throw new Error("missing root");
    const linked = await postJson(
      envelope(id, [
        event("sync-test-server-link", learnerId, {
          status: "LATE",
          sequence: 2,
          correctsServerEventId: rootId,
        }),
      ]),
    );
    expect(linked.status).toBe(200);
    const serverLink = await rows("sync-test-server-link");
    expect(serverLink[0]?.correctsRecordId).toBe(rootId);

    const chain = await postJson(
      envelope(id, [
        event("sync-test-chain", learnerId, {
          status: "PRESENT",
          sequence: 3,
          correctsClientEventId: "sync-test-server-link",
        }),
      ]),
    );
    expect(chain.status).toBe(200);
    const chainRow = await rows("sync-test-chain");
    expect(chainRow[0]?.correctsRecordId).toBe(serverLink[0]?.id);

    const sibling = await postJson(
      envelope(id, [
        event("sync-test-sibling", learnerId, {
          status: "EXCUSED",
          reasonCode: "FAMILY_CARE",
          sequence: 4,
          correctsServerEventId: rootId,
        }),
      ]),
    );
    expect(sibling.status).toBe(200);
    const siblingRow = await rows("sync-test-sibling");
    expect(siblingRow[0]?.correctsRecordId).toBe(rootId);
    expect(siblingRow[0]?.correctsRecordId).not.toBe(chainRow[0]?.id);
    if (!siblingRow[0]?.receiptOrder || !chainRow[0]?.receiptOrder) throw new Error("missing receipt order");
    expect(siblingRow[0].receiptOrder > chainRow[0].receiptOrder).toBe(true);
    const again = await readTwice(learnerId);
    expect(again[0]?.clientEventId).toBe("sync-test-sibling");
    expect(again[1]?.clientEventId).toBe("sync-test-sibling");
  });

  it("does not store a correction whose predecessor is not on the server yet", async () => {
    holder.userId = teacherOne.id;
    const id = phone();
    const response = await postJson(
      envelope(id, [
        event("sync-test-waiting", learnerId, { status: "LATE", sequence: 2, correctsClientEventId: "sync-test-not-here" }),
      ]),
    );
    const body = (await response.json()) as { results: { clientEventId: string; outcome: string; code?: string }[] };
    expect(body.results).toEqual([{ clientEventId: "sync-test-waiting", outcome: "retryable_failure", code: "predecessor" }]);
    expect(await rows("sync-test-waiting")).toHaveLength(0);
  });

  it("accepts the same correction twice and rejects a changed predecessor", async () => {
    holder.userId = teacherOne.id;
    const id = phone();
    const opened = await postJson(
      envelope(id, [
        event("sync-test-keep", learnerId, { status: "ABSENT", reasonCode: "ILLNESS" }),
        event("sync-test-other-root", learnerId, { status: "PRESENT", sequence: 2 }),
      ]),
    );
    expect(opened.status).toBe(200);
    const kept = await rows("sync-test-keep");
    const other = await rows("sync-test-other-root");
    const correction = event("sync-test-same-fix", learnerId, {
      status: "LATE",
      sequence: 3,
      correctsClientEventId: "sync-test-keep",
    });
    const first = await postJson(envelope(id, [correction]));
    expect(first.status).toBe(200);
    const stored = await rows("sync-test-same-fix");
    expect(stored[0]?.correctsRecordId).toBe(kept[0]?.id);
    const second = await postJson(envelope(id, [correction]));
    const secondBody = (await second.json()) as { results: { outcome: string }[] };
    expect(secondBody.results).toEqual([{ clientEventId: "sync-test-same-fix", outcome: "already_accepted" }]);
    expect(await rows("sync-test-same-fix")).toHaveLength(1);

    const changed = await postJson(
      envelope(id, [
        event("sync-test-same-fix", learnerId, {
          status: "LATE",
          sequence: 3,
          correctsServerEventId: other[0]?.id,
        }),
      ]),
    );
    const changedBody = (await changed.json()) as { results: { outcome: string; code?: string }[] };
    expect(changedBody.results).toEqual([{ clientEventId: "sync-test-same-fix", outcome: "rejected", code: "different_mark" }]);
    const after = await rows("sync-test-same-fix");
    expect(after).toHaveLength(1);
    expect(after[0]?.correctsRecordId).toBe(kept[0]?.id);
    expect(after[0]?.status).toBe("LATE");
  });

  it("retries a legacy row without attaching a correction link", async () => {
    holder.userId = teacherOne.id;
    const id = phone();
    const opened = await postJson(envelope(id, [event("sync-test-legacy-anchor", learnerId)]));
    expect(opened.status).toBe(200);
    const anchor = await rows("sync-test-legacy-anchor");
    const when = new Date("2026-11-01T00:00:00.000Z");
    await prisma.attendanceRecord.create({
      data: {
        clientEventId: "sync-test-legacy-row",
        learnerId,
        sessionId,
        status: "PRESENT",
        reasonCode: null,
        deviceId: id,
        recordedById: teacherOne.id,
        recordedAt: when,
        syncedAt: when,
        createdAt: when,
        createdOffline: true,
        receiptOrder: null,
        correctsRecordId: null,
      },
    });
    const retry = await postJson(
      envelope(id, [
        event("sync-test-legacy-row", learnerId, { correctsServerEventId: anchor[0]?.id }),
      ]),
    );
    const body = (await retry.json()) as { results: { outcome: string }[] };
    expect(body.results).toEqual([{ clientEventId: "sync-test-legacy-row", outcome: "already_accepted" }]);
    const legacy = await rows("sync-test-legacy-row");
    expect(legacy).toHaveLength(1);
    expect(legacy[0]?.receiptOrder).toBeNull();
    expect(legacy[0]?.correctsRecordId).toBeNull();
    expect(legacy[0]?.status).toBe("PRESENT");
  });

  it("rejects a correction aimed at another learner or another class", async () => {
    holder.userId = teacherOne.id;
    const id = phone();
    const second = (
      await prisma.enrollment.findFirstOrThrow({
        where: { sectionId: morningId, status: "ACTIVE", learnerId: { not: learnerId } },
        select: { learnerId: true },
      })
    ).learnerId;
    const opened = await postJson(
      envelope(id, [event("sync-test-cross-root", learnerId, { status: "PRESENT" })]),
    );
    expect(opened.status).toBe(200);
    const root = await rows("sync-test-cross-root");
    const otherLearner = await postJson(
      envelope(id, [
        event("sync-test-cross-learner", second, {
          status: "LATE",
          sequence: 2,
          correctsServerEventId: root[0]?.id,
        }),
      ]),
    );
    const learnerBody = (await otherLearner.json()) as { results: { outcome: string; code?: string }[] };
    expect(learnerBody.results).toEqual([
      { clientEventId: "sync-test-cross-learner", outcome: "rejected", code: "invalid_correction" },
    ]);
    expect(await rows("sync-test-cross-learner")).toHaveLength(0);

    const otherSession = await prisma.classSession.findFirstOrThrow({
      where: { sectionId: morningId, id: { not: sessionId } },
      select: { id: true },
    });
    const elsewhere = await postJson(
      envelope(id, [
        event("sync-test-cross-elsewhere", learnerId, { classSessionId: otherSession.id, sequence: 3 }),
      ]),
    );
    expect(elsewhere.status).toBe(200);
    const elsewhereRow = await rows("sync-test-cross-elsewhere");
    const wrongClass = await postJson(
      envelope(id, [
        event("sync-test-cross-class", learnerId, {
          status: "ABSENT",
          reasonCode: "UNKNOWN",
          sequence: 4,
          correctsServerEventId: elsewhereRow[0]?.id,
        }),
      ]),
    );
    const classBody = (await wrongClass.json()) as { results: { outcome: string; code?: string }[] };
    expect(classBody.results).toEqual([
      { clientEventId: "sync-test-cross-class", outcome: "rejected", code: "invalid_correction" },
    ]);
    expect(await rows("sync-test-cross-class")).toHaveLength(0);
    expect((await rows("sync-test-cross-elsewhere"))[0]?.status).toBe("PRESENT");
  });
});

async function readTwice(learner: string) {
  const select = {
    clientEventId: true,
    receiptOrder: true,
    syncedAt: true,
    createdAt: true,
  } as const;
  const where = { learnerId: learner, clientEventId: { startsWith: "sync-test-root" } };
  const first = await prisma.attendanceRecord.findMany({ where, select, orderBy: { receiptOrder: "desc" } });
  const second = await prisma.attendanceRecord.findMany({ where, select, orderBy: { receiptOrder: "desc" } });
  const siblingWhere = {
    learnerId: learner,
    clientEventId: { in: ["sync-test-root", "sync-test-server-link", "sync-test-chain", "sync-test-sibling"] },
  };
  const siblingFirst = await prisma.attendanceRecord.findMany({
    where: siblingWhere,
    select,
    orderBy: { receiptOrder: "desc" },
  });
  const siblingSecond = await prisma.attendanceRecord.findMany({
    where: siblingWhere,
    select,
    orderBy: { receiptOrder: "desc" },
  });
  expect(siblingSecond.map((row) => row.clientEventId)).toEqual(siblingFirst.map((row) => row.clientEventId));
  return [siblingFirst[0], siblingSecond[0], first[0]];
}
