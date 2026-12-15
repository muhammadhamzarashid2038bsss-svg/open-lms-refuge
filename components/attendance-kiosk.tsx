"use client";

import { useEffect, useRef, useState } from "react";
import { AttendanceSheetView } from "@/components/attendance-sheet";
import { useT } from "@/components/i18n/locale-provider";
import { Alert } from "@/src/components/ui/alert";
import {
  applyLocalEvents,
  newLocalEventId,
  readLocalAttendance,
  saveLocalAttendance,
  storeAuthorizedClass,
  type AuthorizedClock,
} from "@/lib/device/local-attendance";
import { phoneAttendanceLines, phoneSyncNotes, type PhoneLine } from "@/lib/device/phone-lines";
import { readRetryMeta } from "@/lib/sync/local";
import { ATTENDANCE_SAVED_EVENT, ATTENDANCE_SYNC_EVENT } from "@/lib/sync/trigger";
import type { AccountRef } from "@/lib/device/offline-decisions";
import {
  chooseReason,
  chooseStatus,
  draftFromLearner,
  pendingMarks,
  type AbsenceReasonName,
  type AttendanceLearnerRow,
  type AttendanceStatusName,
  type LearnerDraft,
} from "@/lib/lms/attendance";

const UNAVAILABLE = "Local attendance saving is unavailable on this phone. The marks were not stored.";
const SIGN_IN_UNAVAILABLE = "This sign-in cannot be kept on this phone. Local attendance saving is unavailable.";
const CHOOSE_ONE = "Choose a status for at least one learner. Learners left unmarked are not saved.";

export function AttendanceKiosk({
  sectionId,
  sessionId,
  sectionName,
  classTitle,
  whenLabel,
  cancelled,
  learners,
  owner,
  clock,
}: {
  sectionId: string;
  sessionId: string;
  sectionName: string;
  classTitle: string;
  whenLabel: string;
  cancelled: boolean;
  learners: AttendanceLearnerRow[];
  owner: AccountRef;
  clock: AuthorizedClock | null;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<number | null>(null);
  const [lines, setLines] = useState<PhoneLine[]>([]);
  const [drafts, setDrafts] = useState<LearnerDraft[]>(() => learners.map(draftFromLearner));
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const touched = useRef(false);

  useEffect(() => {
    let stop = false;
    async function load() {
      const factory = globalThis.indexedDB;
      if (!factory) {
        if (!stop) {
          setMessage(UNAVAILABLE);
          setWaiting(null);
          setReady(true);
        }
        return;
      }
      if (clock) {
        const stored = await storeAuthorizedClass({
          factory,
          owner,
          sectionId,
          classSessionId: sessionId,
          sectionName,
          classTitle,
          whenLabel,
          clock,
          // Null means this learner had no server row when the class was opened.
          learners: learners.map((learner) => ({
            learnerId: learner.id,
            displayName: learner.displayName,
            learnerCode: learner.learnerCode,
            serverAttendanceRecordId: learner.saved?.eventId ?? null,
            serverStatus: learner.saved?.status ?? null,
            serverReasonCode: learner.saved?.reasonCode ?? null,
          })),
          phoneNow: new Date(),
        });
        if (stop) return;
        if (!stored.ok) setMessage(stored.message);
      } else if (!stop) {
        setMessage(SIGN_IN_UNAVAILABLE);
      }
      const view = await readLocalAttendance(factory, owner, { sectionId, classSessionId: sessionId });
      if (stop) return;
      if (!view.ok) {
        setMessage(view.message);
        setWaiting(null);
        setReady(true);
        return;
      }
      if (!touched.current) setDrafts(applyLocalEvents(learners, view.sessionEvents));
      const meta = await readRetryMeta(factory, owner);
      setLines(phoneAttendanceLines(view.sessionEvents, phoneSyncNotes(meta)));
      setWaiting(view.pendingCount);
      setReady(true);
    }
    void load();
    return () => {
      stop = true;
    };
  }, [classTitle, clock, learners, owner, sectionId, sectionName, sessionId, whenLabel]);

  useEffect(() => {
    let stop = false;
    const refresh = () => {
      void (async () => {
        const factory = globalThis.indexedDB;
        if (!factory) return;
        const view = await readLocalAttendance(factory, owner, { sectionId, classSessionId: sessionId });
        if (stop || !view.ok) return;
        const meta = await readRetryMeta(factory, owner);
        if (stop) return;
        setLines(phoneAttendanceLines(view.sessionEvents, phoneSyncNotes(meta)));
        setWaiting(view.pendingCount);
        if (!touched.current) setDrafts(applyLocalEvents(learners, view.sessionEvents));
      })();
    };
    window.addEventListener(ATTENDANCE_SYNC_EVENT, refresh);
    return () => {
      stop = true;
      window.removeEventListener(ATTENDANCE_SYNC_EVENT, refresh);
    };
  }, [learners, owner, sectionId, sessionId]);

  function update(learnerId: string, next: (draft: LearnerDraft) => LearnerDraft) {
    touched.current = true;
    setMessage(null);
    setDrafts((current) => current.map((draft) => (draft.learnerId === learnerId ? next(draft) : draft)));
  }

  async function onSave() {
    const marks = pendingMarks(drafts);
    if (marks.length === 0) {
      setMessage(CHOOSE_ONE);
      return;
    }
    const factory = globalThis.indexedDB;
    if (!factory) {
      setMessage(UNAVAILABLE);
      setWaiting(null);
      return;
    }
    setSaving(true);
    try {
      // The server save stays in the project for a later stage. This button
      // does not call it. A failed write on the phone is not sent instead.
      const serverIds = new Map(learners.map((learner) => [learner.id, learner.saved?.eventId ?? null]));
      const result = await saveLocalAttendance({
        factory,
        owner,
        sectionId,
        classSessionId: sessionId,
        phoneNow: new Date(),
        marks: marks.map((mark) => ({ ...mark, serverEventId: serverIds.get(mark.learnerId) ?? null })),
      });
      if (!result.ok) {
        setMessage(result.message);
        if (result.unreadable) setWaiting(null);
        return;
      }
      setMessage(result.message);
      setWaiting(result.count);
      const meta = await readRetryMeta(factory, owner);
      setLines(phoneAttendanceLines(result.events, phoneSyncNotes(meta)));
      setDrafts(applyLocalEvents(learners, result.events));
      touched.current = false;
      // Recount only. Save does not upload; Sync remains a separate step.
      window.dispatchEvent(new Event(ATTENDANCE_SAVED_EVENT));
    } finally {
      setSaving(false);
    }
  }

  const names = new Map(learners.map((learner) => [learner.id, learner.displayName]));
  const t = useT();
  const shownMessage =
    message === UNAVAILABLE
      ? t("attendance.localUnavailable")
      : message === SIGN_IN_UNAVAILABLE
        ? t("attendance.signInUnavailable")
        : message === CHOOSE_ONE
          ? t("attendance.chooseOne")
          : message;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold text-balance text-ink lg:text-3xl">{classTitle}</h1>
        <p className="text-sm text-muted">{sectionName}</p>
        <p className="text-base text-ink">{whenLabel}</p>
      </header>
      {ready ? (
        <AttendanceSheetView
          learners={drafts}
          cancelled={cancelled}
          saving={saving}
          message={shownMessage}
          waitingCount={waiting}
          onStatus={(learnerId: string, status: AttendanceStatusName) => update(learnerId, (draft) => chooseStatus(draft, status, newLocalEventId))}
          onReason={(learnerId: string, reason: AbsenceReasonName) => update(learnerId, (draft) => chooseReason(draft, reason, newLocalEventId))}
          onSave={() => {
            void onSave();
          }}
        />
      ) : (
        <Alert variant="info" title={t("common.checkingTitle")}>{t("attendance.checkingPhone")}</Alert>
      )}
      {lines.length > 0 ? (
        <section aria-labelledby="phone-attendance-heading" className="flex flex-col gap-3">
          <h2 id="phone-attendance-heading" className="text-2xl font-semibold">
            {t("attendance.onThisPhone")}
          </h2>
          <p className="text-lg leading-7">{t("attendance.phoneIntro")}</p>
          <ol className="flex flex-col gap-3">
            {lines.map((line) => (
              <li key={line.clientEventId} className="rounded-lg border-2 border-zinc-950 p-3">
                <p className="text-lg font-semibold">{names.get(line.learnerId) ?? t("common.learner")}</p>
                <p className="text-lg">
                  {t(`attendance.status.${line.status}`)}
                  {line.reasonCode ? ` · ${t(`attendance.reason.${line.reasonCode}`)}` : ""}
                </p>
                {line.correction ? <p className="text-lg">{t("attendance.correctsEarlier")}</p> : null}
                <p className="text-lg">{line.detail}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
