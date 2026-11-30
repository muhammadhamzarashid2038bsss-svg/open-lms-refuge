// Which stored attendance rows the "On this phone" list may show, and which
// of those rows the waiting number may count.
// The waiting number matches the signed-in sync card: a mark that can still be
// sent or tried again counts, and a permanent refusal does not.
// A refused or unsendable row stays on the list. Hiding it would look like the
// mark was lost. A correction keeps its predecessor link; this list does not
// delete it.
// When the phone cannot read its send notes, the row stays visible with an
// uncertain status. An empty note is not used, because that would call a
// refused mark "waiting".

import { explainSyncCode } from "@/lib/sync/explain";
import { toWireEvent } from "@/lib/sync/batch";
import { eventsInSequence, type LocalAttendanceEvent } from "./local-attendance";

export const PHONE_LIST_INTRO =
  "Marks still on this phone are listed here. The waiting number counts marks that can still be sent or tried again. A refused mark stays on the list with its reason, and it is not included in that number. If the send notes cannot be read, the mark stays listed and is not called waiting or refused. A correction is a new line, and the earlier mark stays until the server confirms it.";

export const UNCHECKED_SEND_STATUS = "Still on this phone. Its send status could not be checked.";

export type PhoneLineAttention = "waiting" | "refused" | "unchecked";

export type PhoneLine = {
  clientEventId: string;
  learnerId: string;
  status: LocalAttendanceEvent["status"];
  reasonCode: LocalAttendanceEvent["reasonCode"];
  correction: boolean;
  attention: PhoneLineAttention;
  detail: string;
};

/// `readable: false` means the phone could not read the send notes. The caller
/// must not substitute an empty refusal list.
export type PhoneSyncNotes =
  | { readable: true; permanentCodes: Readonly<Record<string, string>> }
  | { readable: false };

export function permanentRefusalCodes(
  events: Record<string, { permanent: boolean; lastCode: string }>,
): Record<string, string> {
  const codes: Record<string, string> = {};
  for (const [id, entry] of Object.entries(events)) {
    if (entry.permanent) codes[id] = entry.lastCode;
  }
  return codes;
}

export function phoneSyncNotes(
  meta: { ok: true; meta: { events: Record<string, { permanent: boolean; lastCode: string }> } } | { ok: false },
): PhoneSyncNotes {
  if (!meta.ok) return { readable: false };
  return { readable: true, permanentCodes: permanentRefusalCodes(meta.meta.events) };
}

function ownedPending(
  events: LocalAttendanceEvent[],
  account: { userId: string; centerId: string; localDeviceId: string },
): LocalAttendanceEvent[] {
  return events.filter(
    (event) =>
      event.syncState === "pending" &&
      event.userId === account.userId &&
      event.centerId === account.centerId &&
      event.localDeviceId === account.localDeviceId,
  );
}

/// Same split as the sync card. A mark waiting on a retry delay, or on an
/// earlier mark, still counts. A permanent refusal does not. A mark that cannot
/// be sent as saved does not count either, and it is still returned in the list.
export function countPhoneAttendance(
  events: LocalAttendanceEvent[],
  account: { userId: string; centerId: string; localDeviceId: string },
  notes: PhoneSyncNotes,
): { waiting: number | null; refused: number } {
  const pending = ownedPending(events, account);
  if (!notes.readable) return { waiting: null, refused: 0 };
  let waiting = 0;
  let refused = 0;
  for (const event of pending) {
    if (notes.permanentCodes[event.clientEventId] || !toWireEvent(event)) refused += 1;
    else waiting += 1;
  }
  return { waiting, refused };
}

export function phoneAttendanceLines(events: LocalAttendanceEvent[], notes: PhoneSyncNotes): PhoneLine[] {
  const lines: PhoneLine[] = [];
  for (const event of eventsInSequence(events)) {
    if (event.syncState !== "pending") continue;
    const correction = Boolean(event.correctsClientEventId || event.correctsServerEventId);
    const base = {
      clientEventId: event.clientEventId,
      learnerId: event.learnerId,
      status: event.status,
      reasonCode: event.reasonCode,
      correction,
    };
    if (!notes.readable) {
      lines.push({ ...base, attention: "unchecked", detail: UNCHECKED_SEND_STATUS });
      continue;
    }
    const code = notes.permanentCodes[event.clientEventId];
    if (code) {
      lines.push({ ...base, attention: "refused", detail: `Refused. ${explainSyncCode(code)}` });
      continue;
    }
    if (!toWireEvent(event)) {
      lines.push({ ...base, attention: "refused", detail: `Cannot be sent. ${explainSyncCode("invalid_event")}` });
      continue;
    }
    lines.push({ ...base, attention: "waiting", detail: "Waiting to send." });
  }
  return lines;
}
