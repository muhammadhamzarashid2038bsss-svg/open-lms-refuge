// Applies a plan that was built on the server from the file and the database.
// The spreadsheet does not choose the centre, the teacher, or the record ids.
// Roster changes share one transaction: if a row no longer matches the preview,
// the whole roster import is thrown away. Attendance inserts are new rows only.
// An existing mark stops the whole attendance import before any new row is written.

import { createHash } from "node:crypto";
import type { AttendanceStatusName } from "../lms/attendance";
import { WEB_KIOSK_DEVICE_LABEL } from "../lms/attendance";
import type { AttendanceCreate, RosterCreate } from "./import-plan";

export class ImportAbort extends Error {
  constructor() {
    super("The centre changed while the file was being checked. Nothing was saved. Preview the file again.");
    this.name = "ImportAbort";
  }
}

export type RosterWrite = {
  learner(learnerId: string): Promise<{ centerId: string; displayName: string } | null>;
  enrollment(sectionId: string, learnerId: string): Promise<{ id: string; status: string } | null>;
  createEnrollment(input: { sectionId: string; learnerId: string; enrolledOn: Date }): Promise<void>;
  activateEnrollment(id: string, enrolledOn: Date): Promise<void>;
  withdrawEnrollment(id: string, withdrawnOn: Date): Promise<void>;
};

export type AttendanceWrite = {
  latestStatus(sessionId: string, learnerId: string): Promise<string | null>;
  ensureDevice(centerId: string, actorId: string, now: Date): Promise<string>;
  insertMarks(
    marks: {
      clientEventId: string;
      learnerId: string;
      sessionId: string;
      status: AttendanceStatusName;
      deviceId: string;
      recordedById: string;
      recordedAt: Date;
    }[],
  ): Promise<void>;
};

/// Stable for one learner and class, so a repeated confirmation hits the
/// unique save id instead of adding a second event.
export function importEventId(sessionId: string, learnerId: string): string {
  const hex = createHash("sha256").update(`spreadsheet:${sessionId}:${learnerId}`).digest("hex").slice(0, 32);
  return `imp${hex}`;
}

export async function applyRosterRows(rows: readonly RosterCreate[], write: RosterWrite, centerId: string, today: Date): Promise<number> {
  let created = 0;
  for (const row of rows) {
    const learner = await write.learner(row.learnerId);
    if (!learner || learner.centerId !== centerId || learner.displayName !== row.displayName) throw new ImportAbort();
    const enrollment = await write.enrollment(row.sectionId, row.learnerId);
    if ((enrollment?.status ?? null) !== row.expectedStatus) throw new ImportAbort();
    if (row.action === "enrol") {
      if (enrollment) await write.activateEnrollment(enrollment.id, today);
      else await write.createEnrollment({ sectionId: row.sectionId, learnerId: row.learnerId, enrolledOn: today });
    } else {
      if (!enrollment) throw new ImportAbort();
      await write.withdrawEnrollment(enrollment.id, today);
    }
    created += 1;
  }
  return created;
}

export async function applyAttendanceRows(
  rows: readonly AttendanceCreate[],
  write: AttendanceWrite,
  actor: { id: string; centerId: string },
  now: Date,
): Promise<number> {
  for (const row of rows) {
    const current = await write.latestStatus(row.sessionId, row.learnerId);
    if (current) throw new ImportAbort();
  }
  if (rows.length === 0) return 0;
  const deviceId = await write.ensureDevice(actor.centerId, actor.id, now);
  await write.insertMarks(
    rows.map((row) => ({
      clientEventId: importEventId(row.sessionId, row.learnerId),
      learnerId: row.learnerId,
      sessionId: row.sessionId,
      status: row.status,
      deviceId,
      recordedById: actor.id,
      recordedAt: now,
    })),
  );
  return rows.length;
}

export function kioskDeviceLabel(): string {
  return WEB_KIOSK_DEVICE_LABEL;
}
