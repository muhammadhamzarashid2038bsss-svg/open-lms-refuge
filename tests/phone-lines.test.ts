import { describe, expect, it } from "vitest";
import type { LocalAttendanceEvent } from "../lib/device/local-attendance";
import { countPhoneAttendance, phoneAttendanceLines, type PhoneSyncNotes } from "../lib/device/phone-lines";

const account = {
  userId: "user-a",
  centerId: "center-a",
  localDeviceId: "44444444-4444-4444-8444-444444444444",
};

const known = (permanentCodes: Record<string, string> = {}): PhoneSyncNotes => ({ readable: true, permanentCodes });

const event = (overrides: Partial<LocalAttendanceEvent> = {}): LocalAttendanceEvent => ({
  clientEventId: "event-0001",
  centerId: account.centerId,
  userId: account.userId,
  localDeviceId: account.localDeviceId,
  sectionId: "11111111-1111-4111-8111-111111111111",
  classSessionId: "22222222-2222-4222-8222-222222222222",
  learnerId: "33333333-3333-4333-8333-333333333333",
  status: "PRESENT",
  reasonCode: null,
  recordedAt: "2026-11-09T01:02:00.000Z",
  sequence: 1,
  correctsClientEventId: null,
  correctsServerEventId: null,
  syncState: "pending",
  ...overrides,
});

describe("on this phone lines", () => {
  it("counts a waiting mark, keeps a refused mark visible, and hides an acknowledged mark", () => {
    const events = [
      event({ clientEventId: "event-acked", syncState: "acknowledged", sequence: 1 }),
      event({ clientEventId: "event-wait", sequence: 2 }),
      event({
        clientEventId: "event-refused",
        sequence: 3,
        status: "ABSENT",
        reasonCode: "ILLNESS",
        correctsClientEventId: "event-acked",
      }),
    ];
    const lines = phoneAttendanceLines(events, known({ "event-refused": "forbidden" }));
    expect(lines.map((line) => line.clientEventId)).toEqual(["event-wait", "event-refused"]);
    expect(lines[0]).toMatchObject({ attention: "waiting", detail: "Waiting to send." });
    expect(lines[1]?.attention).toBe("refused");
    expect(lines[1]?.detail).toContain("Refused.");
    expect(lines[1]?.detail).toContain("This account cannot record that class.");
    expect(lines[1]?.correction).toBe(true);
    expect(countPhoneAttendance(events, account, known({ "event-refused": "forbidden" }))).toEqual({ waiting: 1, refused: 1 });
  });

  it("keeps a correction waiting when its predecessor has not been confirmed", () => {
    const events = [event({ clientEventId: "event-correct", sequence: 2, correctsClientEventId: "event-missing", status: "LATE" })];
    const lines = phoneAttendanceLines(events, known());
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ attention: "waiting", correction: true, detail: "Waiting to send." });
    expect(countPhoneAttendance(events, account, known())).toEqual({ waiting: 1, refused: 0 });
  });

  it("keeps an unsendable mark visible and out of the waiting number", () => {
    const events = [event({ clientEventId: "event-bad", learnerId: "not-a-learner-id" })];
    const lines = phoneAttendanceLines(events, known());
    expect(lines).toHaveLength(1);
    expect(lines[0]?.attention).toBe("refused");
    expect(lines[0]?.detail).toContain("Cannot be sent.");
    expect(lines[0]?.detail).toContain("This mark cannot be sent as it is saved.");
    expect(countPhoneAttendance(events, account, known())).toEqual({ waiting: 0, refused: 1 });
  });

  it("does not hide a mark or call it refused when the send notes cannot be read", () => {
    const events = [event({ clientEventId: "event-wait" })];
    const lines = phoneAttendanceLines(events, { readable: false });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      attention: "unchecked",
      detail: "Still on this phone. Its send status could not be checked.",
    });
    expect(countPhoneAttendance(events, account, { readable: false })).toEqual({ waiting: null, refused: 0 });
  });
});
