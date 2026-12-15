"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Alert } from "@/src/components/ui/alert";
import { useT } from "@/components/i18n/locale-provider";
import {
  ABSENCE_REASONS,
  ATTENDANCE_STATUSES,
  pendingMarks,
  sheetCounts,
  type AbsenceReasonName,
  type AttendanceStatusName,
  type LearnerDraft,
} from "@/lib/lms/attendance";

const focusClass =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-ink";

// A press and a colour change are motion. Phones set to reduce motion keep
// the colour and skip the movement.
const motionClass =
  "transition-[background-color,border-color,transform] duration-[120ms] ease-out active:scale-[0.98] motion-reduce:transition-none! motion-reduce:active:scale-100!";

// Unselected stays an outline. A selected status is a solid colour plus a
// check and the word, so colour is not the only signal. Absent uses the
// lighter red (blush). Late uses lavender because yellow, gold, and orange
// are not used for a status. Excused stays a calm grey-blue.
const selectedClass: Record<AttendanceStatusName, string> = {
  PRESENT: "border-mint-solid bg-mint-solid text-on-accent",
  ABSENT: "border-blush-solid bg-blush-solid text-on-accent",
  LATE: "border-lavender-solid bg-lavender-solid text-on-accent",
  EXCUSED: "border-stone-solid bg-stone-solid text-on-accent",
};

const idleClass = "border-line bg-transparent text-ink hover:bg-ink/5";

const dotClass: Record<AttendanceStatusName, string> = {
  PRESENT: "bg-mint-solid",
  ABSENT: "bg-blush-solid",
  LATE: "bg-lavender-solid",
  EXCUSED: "bg-stone-solid",
};

// A thin colour bar plus a light wash, so a non-present row is easy to scan
// without turning the whole row into a button.
const rowAccent: Record<Exclude<AttendanceStatusName, "PRESENT">, string> = {
  ABSENT: "border-l-blush-solid bg-blush-fill/40 sm:hover:bg-blush-fill/70",
  LATE: "border-l-lavender-solid bg-lavender-fill/40 sm:hover:bg-lavender-fill/70",
  EXCUSED: "border-l-stone-solid bg-stone-fill/60 sm:hover:bg-stone-fill",
};

function statusClass(status: AttendanceStatusName, selected: boolean): string {
  // The word and the check share one centred group. The word keeps the same
  // size and weight when it is selected, so the row does not jump. The check
  // is 9px on a phone and 11px from 640px, with a small gap.
  return `inline-flex min-h-11 w-full items-center justify-center gap-[3px] whitespace-nowrap rounded-[10px] border px-1.5 text-[14px] font-medium leading-none sm:w-[5.5rem] sm:shrink-0 sm:gap-1 sm:px-1.5 sm:text-sm ${motionClass} ${focusClass} ${selected ? selectedClass[status] : idleClass}`;
}

function changedSinceSave(learner: LearnerDraft): boolean {
  return pendingMarks([learner]).length > 0;
}

function countStatus(learners: LearnerDraft[], status: AttendanceStatusName | null): number {
  return learners.filter((learner) => learner.status === status).length;
}

export function AttendanceSheetView({
  learners,
  cancelled,
  saving,
  message,
  waitingCount: _waitingCount = null,
  onStatus,
  onReason,
  onSave,
}: {
  learners: LearnerDraft[];
  cancelled: boolean;
  saving: boolean;
  message: string | null;
  // The sync strip already says how many marks are waiting to send.
  // This sheet does not repeat that count.
  waitingCount?: number | null;
  onStatus: (learnerId: string, status: AttendanceStatusName) => void;
  onReason: (learnerId: string, reason: AbsenceReasonName) => void;
  onSave: () => void;
}) {
  void _waitingCount;
  const t = useT();
  const counts = sheetCounts(learners);
  const changeLabel = counts.pending === 1 ? t("attendance.changesOne") : t("attendance.changesMany", { count: counts.pending });
  const canSave = !saving && counts.pending > 0;
  const total = learners.length;
  const late = countStatus(learners, "LATE");
  const excused = countStatus(learners, "EXCUSED");
  const learnerCount = total === 1 ? t("attendance.learnersOne", { count: total }) : t("attendance.learnersMany", { count: total });
  const summaryItems: { key: string; label: string; dot: string }[] = [
    { key: "present", label: t("attendance.count.present", { count: countStatus(learners, "PRESENT") }), dot: dotClass.PRESENT },
    { key: "absent", label: t("attendance.count.absent", { count: countStatus(learners, "ABSENT") }), dot: dotClass.ABSENT },
  ];
  if (late > 0) summaryItems.push({ key: "late", label: t("attendance.count.late", { count: late }), dot: dotClass.LATE });
  if (excused > 0) summaryItems.push({ key: "excused", label: t("attendance.count.excused", { count: excused }), dot: dotClass.EXCUSED });
  summaryItems.push({
    key: "unmarked",
    label: t("attendance.count.unmarked", { count: countStatus(learners, null) }),
    dot: "border border-muted bg-transparent",
  });

  const listRef = useRef<HTMLDivElement>(null);
  const [scrollEdges, setScrollEdges] = useState({ top: false, bottom: false });

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    // The fades sit on the desktop scroller only, and only on the side that
    // still has names out of view. A phone scrolls the page, so it has none.
    const measure = () => {
      if (window.matchMedia("(max-width: 639px)").matches) {
        setScrollEdges({ top: false, bottom: false });
        return;
      }
      setScrollEdges({
        top: list.scrollTop > 4,
        bottom: list.scrollHeight - list.clientHeight - list.scrollTop > 4,
      });
    };
    measure();
    list.addEventListener("scroll", measure, { passive: true });
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(list);
    window.addEventListener("resize", measure);
    return () => {
      list.removeEventListener("scroll", measure);
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [learners.length]);

  return (
    <div className="flex flex-col gap-3">
      <p className="max-w-prose text-base leading-normal text-pretty">
        Unmarked learners stay unmarked. They are not saved as absent or present.
      </p>
      {cancelled ? <p className="text-base font-semibold">This class is cancelled.</p> : null}
      {/* Centred only from 640px. The note above and Session history stay full width. */}
      <section className="flex w-full max-w-[760px] flex-col rounded-2xl border border-line bg-card shadow-sm sm:mx-auto">
        <div
          data-attendance-card-header=""
          className="flex flex-col gap-2 border-b border-line bg-ink/[0.04] px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          {/* Each count is one piece, so a narrow phone wraps between counts
              and never starts a line with a separator. */}
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-ink" data-attendance-summary="">
            <span className="font-semibold whitespace-nowrap">
              {learnerCount}
            </span>
            {summaryItems.map((item) => (
              <span key={item.key} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${item.dot}`} />
                {item.label}
              </span>
            ))}
          </p>
          {counts.unmarked > 0 ? (
            <button
              className={`inline-flex min-h-11 w-full items-center justify-center rounded-[10px] border border-line bg-page px-4 py-2.5 text-base font-semibold text-ink sm:w-auto ${motionClass} ${focusClass}`}
              type="button"
              onClick={() => {
                // Fills blank rows only. Each tap is the same explicit status
                // choice as pressing Present. Nothing is stored until Save.
                for (const learner of learners) {
                  if (learner.status === null) onStatus(learner.learnerId, "PRESENT");
                }
              }}
            >
              {t("attendance.markAllPresent")}
            </button>
          ) : null}
        </div>
        <div className="relative">
          {/* From 640px the names scroll inside a tall window (about six to eight
              rows). The summary and Save stay outside that window. Phones scroll
              the page, because a second scroller is awkward on a small screen. */}
          <div
            ref={listRef}
            data-learner-list=""
            tabIndex={0}
            aria-label={t("attendance.listLabel")}
            className="flex max-h-none flex-col overflow-visible focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-3px] focus-visible:outline-ink sm:h-[clamp(420px,62vh,720px)] sm:overflow-y-auto sm:[scrollbar-gutter:stable] sm:[scrollbar-width:thin] sm:[&::-webkit-scrollbar]:w-2 sm:[&::-webkit-scrollbar-thumb]:rounded-full sm:[&::-webkit-scrollbar-thumb]:bg-line"
          >
            {learners.map((learner) => {
              const unsaved = changedSinceSave(learner);
              const accent = learner.status && learner.status !== "PRESENT" ? rowAccent[learner.status] : "border-l-transparent sm:hover:bg-ink/[0.04]";
              return (
                <article
                  key={learner.learnerId}
                  id={`learner-${learner.learnerId}`}
                  aria-labelledby={`learner-name-${learner.learnerId}`}
                  className={`min-w-0 border-b border-l-[3px] border-line px-1 py-3.5 last:border-b-0 sm:px-3 ${accent}`}
                >
                  <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <div className="min-w-0 sm:max-w-[16rem]">
                      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                        <h2
                          id={`learner-name-${learner.learnerId}`}
                          className="min-w-0 text-[17px]! font-semibold text-ink sm:truncate sm:text-[18px]!"
                        >
                          {learner.displayName}
                        </h2>
                        <p className="text-[12px] text-muted tabular-nums">{learner.learnerCode}</p>
                      </div>
                      {unsaved ? <p className="text-sm text-muted">{t("attendance.notSavedYet")}</p> : null}
                    </div>
                    {/* Two columns at 360px and below, where four words plus a
                        check do not keep 6px of space on each side. */}
                    <div
                      className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-1 min-[361px]:grid-cols-[repeat(4,minmax(0,1fr))] min-[361px]:gap-1 sm:flex sm:shrink-0 sm:justify-end sm:gap-2"
                      role="group"
                      aria-label={t("attendance.statusFor", { name: learner.displayName })}
                    >
                      {ATTENDANCE_STATUSES.map((status) => {
                        const selected = learner.status === status;
                        return (
                          <button
                            key={status}
                            className={statusClass(status, selected)}
                            type="button"
                            data-attendance-status=""
                            aria-pressed={selected}
                            onClick={() => onStatus(learner.learnerId, status)}
                          >
                            {selected ? (
                              <Check aria-hidden="true" className="size-[9px] shrink-0 sm:size-[11px]" strokeWidth={2.5} />
                            ) : null}
                            <span>{t(`attendance.status.${status}`)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {learner.status === "ABSENT" ? (
                    <div className="mt-2" role="group" aria-label={t("attendance.reasonFor", { name: learner.displayName })}>
                      <p className="text-sm leading-5 text-muted">{t("attendance.reasonHint")}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {ABSENCE_REASONS.map((reason) => {
                          const selected = learner.reasonCode === reason;
                          return (
                            <button
                              key={reason}
                              className={`inline-flex min-h-11 items-center gap-1 rounded-full border px-3 py-2 text-sm font-medium text-balance ${motionClass} ${focusClass} ${
                                selected ? "border-ink bg-ink text-page" : "border-line bg-transparent text-ink hover:bg-ink/5"
                              }`}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => onReason(learner.learnerId, reason)}
                            >
                              {selected ? <Check aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.5} /> : null}
                              {t(`attendance.reason.${reason}`)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
          <div
            aria-hidden="true"
            data-scroll-fade="top"
            className={`pointer-events-none absolute inset-x-0 top-0 z-10 hidden h-4 bg-gradient-to-b from-card to-transparent sm:block ${scrollEdges.top ? "opacity-100" : "opacity-0"}`}
          />
          <div
            aria-hidden="true"
            data-scroll-fade="bottom"
            className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 hidden h-4 bg-gradient-to-t from-card to-transparent sm:block ${scrollEdges.bottom ? "opacity-100" : "opacity-0"}`}
          />
        </div>
        <div
          data-attendance-actions=""
          className="sticky bottom-0 z-20 flex shrink-0 flex-col gap-2 border-t border-line bg-ink/[0.04] px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p aria-live="polite" className="text-base font-semibold text-ink">
              {changeLabel}
            </p>
            <button
              className={`inline-flex min-h-11 w-full items-center justify-center rounded-[10px] px-4 py-2.5 text-base font-semibold text-balance sm:w-auto disabled:active:scale-100 ${motionClass} ${focusClass} ${
                canSave
                  ? "border border-ink bg-ink text-page shadow-sm hover:bg-ink/90"
                  : "border border-line bg-transparent text-muted shadow-none"
              }`}
              type="button"
              onClick={onSave}
              disabled={saving || counts.pending === 0}
            >
              {saving ? t("common.saving") : t("attendance.save")}
            </button>
          </div>
          {message ? (
            <Alert result variant="error" title={t("common.notSaved")}>
              {message}
            </Alert>
          ) : null}
        </div>
      </section>
    </div>
  );
}
