import {
  ABSENCE_REASONS,
  ATTENDANCE_STATUSES,
  attendanceCardLine,
  reasonLabel,
  sheetCounts,
  statusLabel,
  type AbsenceReasonName,
  type AttendanceStatusName,
  type LearnerDraft,
} from "@/lib/lms/attendance";

// About 44px on a phone and 48px on a wider screen. A class of 15 to 30
// learners cannot use a 64px button on every row, and a smaller target is
// still large enough to tap.
const tapClass =
  "inline-flex min-h-11 w-full items-center justify-center rounded-md border border-zinc-950 px-3 py-1 text-center text-sm font-semibold leading-5 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-zinc-950 sm:min-h-12";

function statusLine(learner: LearnerDraft): string {
  return attendanceCardLine(learner);
}

function statusClass(selected: boolean): string {
  // Color is set once here. Putting both text colors on the same button lets
  // the stylesheet pick one, and a selected tap can become black on black.
  return selected ? `${tapClass} bg-zinc-950 text-white` : `${tapClass} bg-white text-zinc-950`;
}

export function AttendanceSheetView({
  learners,
  cancelled,
  saving,
  message,
  waitingCount = null,
  onStatus,
  onReason,
  onSave,
}: {
  learners: LearnerDraft[];
  cancelled: boolean;
  saving: boolean;
  message: string | null;
  // Null means the phone has not confirmed a count. Zero is a confirmed empty queue.
  waitingCount?: number | null;
  onStatus: (learnerId: string, status: AttendanceStatusName) => void;
  onReason: (learnerId: string, reason: AbsenceReasonName) => void;
  onSave: () => void;
}) {
  const counts = sheetCounts(learners);
  return (
    // The class list is the part that scrolls. Save stays under that box, in
    // normal page flow, so a fixed bar cannot cover the status buttons on a
    // shared phone. The list grows with the screen and keeps a minimum height
    // on a short one, so the page itself can scroll instead of crushing a card.
    // Each card refuses to shrink, so the box scrolls the whole card rather
    // than cutting off its buttons.
    <div className="flex flex-col gap-3">
      <p className="text-base leading-6">
        Unmarked learners stay unmarked. They are not saved as absent or present.
      </p>
      {cancelled ? <p className="text-base font-semibold">This class is cancelled.</p> : null}
      <div
        data-learner-list=""
        className="flex max-h-[max(16rem,calc(100dvh-var(--app-header-height,12rem)-12rem))] flex-col gap-2 overflow-y-auto overscroll-contain"
      >
        {learners.map((learner) => {
          const unmarked = learner.status === null;
          const pending = Boolean(learner.clientEventId);
          return (
            <article
              key={learner.learnerId}
              id={`learner-${learner.learnerId}`}
              aria-labelledby={`learner-name-${learner.learnerId}`}
              className={
                unmarked
                  ? "shrink-0 rounded-md border border-dashed border-zinc-800 bg-white px-3 py-2"
                  : pending
                    ? "shrink-0 rounded-md border-2 border-zinc-950 bg-white px-3 py-2"
                    : "shrink-0 rounded-md border border-zinc-300 bg-white px-3 py-2"
              }
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <h2 id={`learner-name-${learner.learnerId}`} className="text-base font-semibold leading-5">
                  {learner.displayName}
                </h2>
                <p className="text-sm leading-5 text-zinc-700">{learner.learnerCode}</p>
              </div>
              <p className="text-sm font-medium leading-5">{statusLine(learner)}</p>
              {learner.reasonCode ? <p className="text-sm leading-5">Reason: {reasonLabel(learner.reasonCode)}</p> : null}
              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="group" aria-label={`Status for ${learner.displayName}`}>
                {ATTENDANCE_STATUSES.map((status) => {
                  const selected = learner.status === status;
                  return (
                    <button
                      key={status}
                      className={statusClass(selected)}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onStatus(learner.learnerId, status)}
                    >
                      {statusLabel(status)}
                    </button>
                  );
                })}
              </div>
              {learner.status === "ABSENT" || learner.status === "EXCUSED" ? (
                <div className="mt-2" role="group" aria-label={`Optional reason for ${learner.displayName}`}>
                  <p className="text-sm font-medium leading-5">Reason, optional. Tap again to clear it.</p>
                  <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {ABSENCE_REASONS.map((reason) => {
                      const selected = learner.reasonCode === reason;
                      return (
                        <button
                          key={reason}
                          className={statusClass(selected)}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => onReason(learner.learnerId, reason)}
                        >
                          {reasonLabel(reason)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}
        {counts.unmarkedNames.length > 0 ? (
          <div>
            <p className="text-sm">Still unmarked, and not included in the save:</p>
            <ul className="list-disc pl-5 text-sm">
              {learners
                .filter((learner) => learner.status === null)
                .map((learner) => (
                  <li key={learner.learnerId}>{learner.displayName}</li>
                ))}
            </ul>
          </div>
        ) : null}
      </div>
      <div
        data-attendance-actions=""
        className="flex shrink-0 flex-col gap-2 border-t-2 border-zinc-950 bg-white pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <p aria-live="polite" className="text-base font-semibold">
          Marked {counts.marked}. Not marked yet {counts.unmarked}. Ready to save {counts.pending}.
        </p>
        {typeof waitingCount === "number" ? (
          <p aria-live="polite" className="text-base font-semibold">
            Waiting to send: {waitingCount}
          </p>
        ) : null}
        {counts.unmarkedNames.length > 0 ? (
          <p className="text-sm">Still unmarked, and not included in the save. Their names are in the list above.</p>
        ) : (
          <p className="text-sm">Everyone on this list has a status. Only changes are saved.</p>
        )}
        <button
          className="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-zinc-950 px-4 text-base font-semibold text-white focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-zinc-950 disabled:opacity-60"
          type="button"
          onClick={onSave}
          disabled={saving || counts.pending === 0}
        >
          {saving ? "Saving…" : "Save attendance"}
        </button>
        {message ? (
          <p role="alert" className="text-sm font-medium">
            {message}
          </p>
        ) : null}
      </div>
    </div>
  );
}
