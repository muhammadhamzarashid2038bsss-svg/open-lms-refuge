import { Check } from "lucide-react";
import { Alert } from "@/src/components/ui/alert";
import { Badge } from "@/src/components/ui/badge";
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

const tapClass =
  "inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-lg border px-3 py-2 text-center text-sm font-semibold leading-5 text-balance focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-ink sm:w-auto";

const statusTone: Record<AttendanceStatusName, { selected: string; idle: string; badge: "mint" | "rose" | "butter" | "sky" }> = {
  PRESENT: { selected: "border-mint-solid bg-mint-solid text-on-accent", idle: "border-mint-solid/40 bg-mint-fill text-mint-ink", badge: "mint" },
  ABSENT: { selected: "border-rose-solid bg-rose-solid text-on-accent", idle: "border-rose-solid/40 bg-rose-fill text-rose-ink", badge: "rose" },
  LATE: { selected: "border-butter-solid bg-butter-solid text-on-accent", idle: "border-butter-solid/40 bg-butter-fill text-butter-ink", badge: "butter" },
  EXCUSED: { selected: "border-sky-solid bg-sky-solid text-on-accent", idle: "border-sky-solid/40 bg-sky-fill text-sky-ink", badge: "sky" },
};

function statusLine(learner: LearnerDraft): string {
  return attendanceCardLine(learner);
}

function statusClass(status: AttendanceStatusName, selected: boolean): string {
  const tone = statusTone[status];
  return `${tapClass} ${selected ? tone.selected : tone.idle}`;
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
    // The old list was a nested scrolling box so Save could sit under it
    // without covering the status buttons. A sticky bar does that job now,
    // and the class list uses the page scroll instead.
    <div className="flex flex-col gap-3">
      <p className="max-w-prose text-base leading-normal text-pretty">
        Unmarked learners stay unmarked. They are not saved as absent or present.
      </p>
      {cancelled ? <p className="text-base font-semibold">This class is cancelled.</p> : null}
      <div data-learner-list="" className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {learners.map((learner) => {
          return (
            <article
              key={learner.learnerId}
              id={`learner-${learner.learnerId}`}
              aria-labelledby={`learner-name-${learner.learnerId}`}
              className="min-w-0 rounded-2xl border border-line bg-card p-4 shadow-sm"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <h2 id={`learner-name-${learner.learnerId}`} className="sr-only">
                  {learner.displayName}
                </h2>
                <Badge tone="sky">{learner.displayName}</Badge>
                <Badge tone="teal">{learner.learnerCode}</Badge>
                <Badge tone={learner.status ? statusTone[learner.status].badge : "lavender"}>{statusLine(learner)}</Badge>
              </div>
              {learner.reasonCode ? <p className="text-sm leading-5">Reason: {reasonLabel(learner.reasonCode)}</p> : null}
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={`Status for ${learner.displayName}`}>
                {ATTENDANCE_STATUSES.map((status) => {
                  const selected = learner.status === status;
                  return (
                    <button
                      key={status}
                      className={statusClass(status, selected)}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onStatus(learner.learnerId, status)}
                    >
                      {selected ? <Check aria-hidden="true" className="size-4" /> : null}
                      {statusLabel(status)}
                    </button>
                  );
                })}
              </div>
              {learner.status === "ABSENT" || learner.status === "EXCUSED" ? (
                <div className="mt-3" role="group" aria-label={`Optional reason for ${learner.displayName}`}>
                  <p className="text-sm font-medium leading-5">Reason, optional. Tap again to clear it.</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {ABSENCE_REASONS.map((reason) => {
                      const selected = learner.reasonCode === reason;
                      return (
                        <button
                          key={reason}
                          className={`inline-flex min-h-11 items-center rounded-full border px-3 py-2 text-sm font-medium text-balance ${
                            selected ? "border-lavender-solid bg-lavender-solid text-on-accent" : "border-lavender-accent/40 bg-lavender-fill text-lavender-ink"
                          }`}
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
        className="sticky bottom-0 z-20 flex shrink-0 flex-col gap-2 border-t border-line bg-page pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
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
          className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-ink px-4 py-2.5 text-base font-semibold text-balance text-page focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-60 sm:w-auto"
          type="button"
          onClick={onSave}
          disabled={saving || counts.pending === 0}
        >
          {saving ? "Saving…" : "Save attendance"}
        </button>
        {message ? <Alert result variant="error" title="Not saved">{message}</Alert> : null}
      </div>
    </div>
  );
}
