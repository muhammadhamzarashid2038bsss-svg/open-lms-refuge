import Link from "next/link";
import { EmptyState } from "@/src/components/ui/empty-state";
import type { ReactNode } from "react";
import { TRAJECTORY_RULE, type LearnerPerformance, type SectionPerformance } from "@/lib/lms/dashboard-metrics";

const ATTENDANCE_NOTE =
  "Attendance rate is Present and Late divided by classes with a recorded mark. A blank sheet is left out of that rate. Attendance coverage is classes with a recorded mark divided by every class that already happened. If classes happened and none were marked, the rate says no attendance was recorded and coverage is 0.0%.";

/// auto lets a long phrase take the width it needs. Equal fixed columns
/// were painting "Attendance coverage" into the next cell.
const tableClass = "w-full table-auto border-collapse break-words text-left text-base";
/// Explanations stay at the usual reading width. From 1280px that column
/// sits in the middle of the wider table area. w-full stops a short line
/// from shrinking and sliding to a different left edge. The words stay
/// left-aligned.
/// Results and the back link share the title's left edge. Explanations sit
/// in one closed disclosure at the usual reading width, still left-aligned.
const readingClass = "w-full";
const cellClass = "border-b border-zinc-300 px-3 py-2 align-top";
const headClass = "border-b-2 border-zinc-950 px-3 py-2 align-bottom font-semibold whitespace-normal";

type PerformanceRow = { key: string; renderCells: () => ReactNode[] };

/// A percent or a count stays on one line. A phrase such as "No graded work" wraps.
function isShortValue(value: ReactNode): boolean {
  if (typeof value !== "string" && typeof value !== "number") return false;
  const text = String(value).trim();
  return text.length > 0 && text.length <= 16 && !/\s/.test(text);
}

function sentencesOf(paragraph: string): string[] {
  return paragraph
    .split(/(?<=\.)\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

function HowNumbers({ paragraphs }: { paragraphs: readonly string[] }) {
  const sentences = paragraphs.flatMap(sentencesOf);
  if (sentences.length === 0) return null;
  return (
    <details className="w-full max-w-prose">
      <summary className="cursor-pointer text-base font-medium text-ink">How these numbers are worked out</summary>
      <div className="mt-3 flex flex-col gap-3">
        {sentences.map((sentence, index) => (
          <p key={`${index}-${sentence.slice(0, 12)}`} className="text-base leading-6 text-ink">
            {sentence}
          </p>
        ))}
      </div>
    </details>
  );
}

function StatTiles({ items }: { items: readonly { label: string; value: string }[] }) {
  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-xl border border-line bg-card p-3">
          <p className="text-2xl font-semibold leading-none text-ink">{item.value}</p>
          <p className="mt-1 text-sm leading-snug text-ink">{item.label}</p>
        </div>
      ))}
    </div>
  );
}

function BackLink({ href, label }: { href: string; label: string }) {
  const rest = label.replace(/^Back\s+/i, "");
  return (
    <p className="text-sm">
      <Link className="inline-flex items-center gap-1 font-medium text-ink underline-offset-2 hover:underline" href={href}>
        <span aria-hidden="true">←</span>
        Back
        {rest ? <span className="sr-only"> {rest}</span> : null}
      </Link>
    </p>
  );
}

/// A many-column table hides later fields on a shared phone. Below 768px
/// the same cells are labelled cards. From 768px the table can scroll
/// sideways so a long section name does not crush the numbers.
function PerformanceTable({
  name,
  caption,
  columns,
  rows,
  stickyFirst = false,
  lead = "th",
}: {
  name: string;
  caption: string;
  columns: readonly string[];
  rows: readonly PerformanceRow[];
  stickyFirst?: boolean;
  lead?: "th" | "td";
}) {
  const headerLead = stickyFirst ? `${headClass} sticky left-0 bg-card` : headClass;
  const bodyLead = stickyFirst
    ? `${cellClass} sticky left-0 bg-card text-left font-medium`
    : lead === "th"
      ? `${cellClass} text-left font-medium`
      : cellClass;
  return (
    <>
      <div className="hidden w-full md:block" data-performance-layout="table" data-performance-table={name}>
        {/* Scroll only when the window is narrower than the columns need.
            From 1280px the auto layout usually fits, so no bar shows. */}
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr>
                {columns.map((column, index) => (
                  <th key={column} className={index === 0 ? `${headerLead} min-w-48 whitespace-normal` : headClass}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const cells = row.renderCells();
                return (
                  <tr key={row.key}>
                    {cells.map((cell, index) => {
                      const leadCell = `${index === 0 ? bodyLead : cellClass} min-w-48 whitespace-normal`;
                      const valueCell = isShortValue(cell)
                        ? `${cellClass} whitespace-nowrap`
                        : `${cellClass} min-w-32 whitespace-normal xl:min-w-0`;
                      return index === 0 && lead === "th" ? (
                        <th key={columns[index]} className={leadCell}>
                          {cell}
                        </th>
                      ) : (
                        <td key={columns[index]} className={index === 0 ? leadCell : valueCell}>
                          {cell}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <div className="flex flex-col gap-3 md:hidden" data-performance-layout="phone" data-performance-table={name}>
        {rows.map((row) => {
          const cells = row.renderCells();
          return (
            <section key={row.key} className="flex min-w-0 flex-col gap-1 break-words rounded-lg border-2 border-ink/15 p-3 md:hidden">
              <p className="text-lg font-medium">
                <span className="block text-base font-semibold">{columns[0]}</span>
                {cells[0]}
              </p>
              {cells.slice(1).map((cell, index) => (
                <p key={columns[index + 1]} className="text-base leading-6">
                  <span className="font-semibold">{columns[index + 1]}: </span>
                  {cell}
                </p>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}

export function SectionPerformanceView({
  model,
  backHref,
  backLabel,
  learnerHref,
}: {
  model: SectionPerformance;
  backHref?: string;
  backLabel?: string;
  learnerHref: (learnerId: string) => string;
}) {
  return (
    <div className="flex flex-col gap-6">
      {backHref && backLabel ? <BackLink href={backHref} label={backLabel} /> : null}
      <StatTiles
        items={[
          { label: "Grade average", value: model.gradeAverageLabel },
          { label: "Learners in that average", value: String(model.learnersInAverage) },
          { label: "Attendance rate", value: model.attendance.confirmedLabel },
          { label: "Attendance coverage", value: model.attendance.coverageLabel },
          { label: "Improving", value: String(model.trajectoryCounts.Improving) },
          { label: "Steady", value: String(model.trajectoryCounts.Steady) },
          { label: "Declining", value: String(model.trajectoryCounts.Declining) },
          { label: "Insufficient data", value: String(model.trajectoryCounts["Insufficient data"]) },
        ]}
      />
      {model.clockLabel ? <p className="text-lg">{model.clockLabel}</p> : null}
      <ReceiptSection
        heading="File receipts over time"
        scopeNote={model.receipts.scopeNote}
        receivedByNowLabel={model.receipts.receivedByNowLabel}
        comparisonNote={model.receipts.comparisonNote}
      >
        {model.receipts.rows.length === 0 && model.receipts.comparisonNote === "No due file assignments yet." ? (
          <p className={`${readingClass} text-lg`}>This section has no digital file assignment yet.</p>
        ) : null}
        {model.receipts.rows.length > 0 ? (
          <PerformanceTable
            name="section-receipts"
            caption={`File receipts for ${model.sectionName}, one row per file assignment, earliest due date first.`}
            columns={["Assignment", "Due", "Expected files", "Received", "Received by now"]}
            rows={model.receipts.rows.map((row) => ({
              key: row.assignmentId,
              renderCells: () => [row.title, row.dueLabel, row.expectedLabel, row.receivedLabel, row.rateLabel],
            }))}
          />
        ) : null}
      </ReceiptSection>
      {model.learners.length === 0 ? (
        <EmptyState className={readingClass} title="No learners">
          No learner is enrolled in this section.
        </EmptyState>
      ) : null}
      {model.learners.length > 0 ? (
        <PerformanceTable
          name="section-learners"
          caption={`Performance for ${model.sectionName}. One row per learner.`}
          stickyFirst
          columns={["Learner", "Grade average", "Awaiting grade", "Files submitted", "Overdue files", "Attendance rate", "Attendance coverage", "Trajectory"]}
          rows={model.learners.map((learner) => ({
            key: learner.id,
            renderCells: () => [
              <>
                <Link className="underline" href={learnerHref(learner.id)}>
                  {learner.displayName}
                </Link>
                <span className="block text-sm font-normal text-muted">{learner.learnerCode}</span>
              </>,
              learner.gradeAverageLabel,
              learner.awaitingGrade,
              learner.files.submittedLabel,
              learner.files.overdueLabel,
              learner.attendance.confirmedLabel,
              learner.attendance.coverageLabel,
              learner.trajectory.label,
            ],
          }))}
        />
      ) : null}
      <HowNumbers
        paragraphs={[
          model.rule,
          `Grade average: ${model.gradeAverageLabel}. Learners in that average: ${model.learnersInAverage}.`,
          `Awaiting grade: ${model.awaitingGrade}. Needs review: ${model.needsReview}.`,
          `Digital files submitted: ${model.files.submittedLabel}. Overdue files: ${model.files.overdueLabel}.`,
          `Attendance rate: ${model.attendance.confirmedLabel}.`,
          `Attendance coverage: ${model.attendance.coverageLabel}.`,
          `Unmarked eligible sessions: ${model.attendance.unmarked}. Unmarked is not absent. Cancelled classes left out: ${model.cancelledSessions}. Future classes left out: ${model.futureSessions}.`,
          `Trajectory: Improving ${model.trajectoryCounts.Improving}, Steady ${model.trajectoryCounts.Steady}, Declining ${model.trajectoryCounts.Declining}, Insufficient data ${model.trajectoryCounts["Insufficient data"]}.`,
          ATTENDANCE_NOTE,
          model.receipts.scopeNote,
          model.receipts.comparisonNote,
        ]}
      />
    </div>
  );
}

export function LearnerPerformanceView({
  sectionName,
  courseTitle,
  learner,
  backHref,
  backLabel,
}: {
  sectionName: string;
  courseTitle: string;
  learner: LearnerPerformance;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="flex flex-col gap-6">
      {backHref && backLabel ? <BackLink href={backHref} label={backLabel} /> : null}
      <p className={`${readingClass} text-lg`}>
        {sectionName}. {courseTitle}. Learner code {learner.learnerCode}.
      </p>
      <StatTiles
        items={[
          { label: "Grade average", value: learner.gradeAverageLabel },
          { label: "Attendance rate", value: learner.attendance.confirmedLabel },
          { label: "Trajectory", value: learner.trajectory.label },
        ]}
      />
      <section className="flex flex-col gap-2">
        <div className={`${readingClass} flex flex-col gap-2`}>
        <h2 className="text-xl font-semibold">Grades and files</h2>
        {learner.rows.length === 0 ? <p className="text-lg">This section has no assignment yet.</p> : null}
        </div>
        {learner.rows.length > 0 ? (
          <PerformanceTable
            name="learner-assignments"
            caption={`Assignments for ${learner.displayName}.`}
            columns={["Assignment", "Kind", "Due", "Maximum", "Mark", "Percent", "Grade", "File"]}
            rows={learner.rows.map((row) => ({
              key: row.assignmentId,
              renderCells: () => [row.title, row.kindLabel, row.dueLabel, row.maxPoints, row.pointsLabel, row.percentLabel, row.gradeStatus, row.fileStatusLabel],
            }))}
          />
        ) : null}
      </section>
      <ReceiptSection
        heading="File receipts over time"
        scopeNote={learner.receipts.scopeNote}
        receivedByNowLabel={learner.receipts.receivedByNowLabel}
        comparisonNote={learner.receipts.comparisonNote}
      >
        {learner.receipts.rows.length === 0 && learner.receipts.comparisonNote === "No due file assignments yet." ? (
          <p className={`${readingClass} text-lg`}>This section has no digital file assignment yet.</p>
        ) : null}
        {learner.receipts.rows.length > 0 ? (
          <PerformanceTable
            name="learner-receipts"
            caption={`File receipts for ${learner.displayName}, earliest due date first.`}
            columns={["Assignment", "Due", "Result", "Received on"]}
            rows={learner.receipts.rows.map((row) => ({
              key: row.assignmentId,
              renderCells: () => [row.title, row.dueLabel, row.result, row.receivedOnLabel],
            }))}
          />
        ) : null}
      </ReceiptSection>
      <section className="flex flex-col gap-2">
        <div className={`${readingClass} flex flex-col gap-2`}>
          <h2 className="text-xl font-semibold">Attendance</h2>
          <AttendanceDetail learner={learner} />
        </div>
        {learner.sessions.length > 0 ? (
          <PerformanceTable
            name="learner-sessions"
            caption={`Eligible sessions for ${learner.displayName}.`}
            lead="td"
            columns={["Date", "Class", "Current status"]}
            rows={learner.sessions.map((session) => ({
              key: session.sessionId,
              renderCells: () => [session.whenLabel, session.title, session.statusLabel],
            }))}
          />
        ) : null}
      </section>
      <HowNumbers
        paragraphs={[
          learner.trajectory.explanation,
          `Grade average ${learner.gradeAverageLabel}. Awaiting grade ${learner.awaitingGrade}. Needs review ${learner.needsReview}. Files ${learner.files.submittedLabel}. Overdue files ${learner.files.overdueLabel}. A paper mark is not a file submission. Needs review marks are shown and left out of the average.`,
          ATTENDANCE_NOTE,
          `Cancelled classes left out: ${learner.cancelledLeftOut}. Future classes left out: ${learner.futureLeftOut}. The current status is the latest mark the server received. An older correction stays in history and is not counted again.`,
          learner.receipts.scopeNote,
          learner.receipts.comparisonNote,
        ]}
      />
    </div>
  );
}

export function CenterPerformanceView({
  sections,
  sectionHref,
}: {
  sections: SectionPerformance[];
  sectionHref: (sectionId: string) => string;
}) {
  return (
      <div className="flex w-full flex-col gap-4">
      {sections.length === 0 ? <p className="text-lg">No sections yet.</p> : null}
      {sections.length > 0 ? (
        <PerformanceTable
          name="center"
          caption="Performance for each section in this center."
          columns={["Section", "Grade average", "Attendance rate", "Attendance coverage", "Overdue files", "Improving", "Steady", "Declining", "Insufficient data"]}
          rows={sections.map((section) => ({
            key: section.sectionId,
            renderCells: () => [
              <>
                <Link className="underline" href={sectionHref(section.sectionId)}>
                  {section.sectionName}
                </Link>
                <span className="block text-sm font-normal text-muted">{section.courseTitle}</span>
              </>,
              section.gradeAverageLabel,
              section.attendance.confirmedLabel,
              section.attendance.coverageLabel,
              section.files.overdueLabel,
              section.trajectoryCounts.Improving,
              section.trajectoryCounts.Steady,
              section.trajectoryCounts.Declining,
              section.trajectoryCounts["Insufficient data"],
            ],
          }))}
        />
      ) : null}
      <HowNumbers
        paragraphs={[
          TRAJECTORY_RULE,
          "The counts below show how many learners have each label. A section does not receive one label of its own.",
          ATTENDANCE_NOTE,
        ]}
      />
    </div>
  );
}

function ReceiptSection({
  heading,
  scopeNote,
  receivedByNowLabel,
  comparisonNote,
  children,
}: {
  heading: string;
  scopeNote: string;
  receivedByNowLabel: string;
  comparisonNote: string;
  children: ReactNode;
}) {
  // The sentences live in the one disclosure. The names stay so callers do not change.
  void scopeNote;
  void comparisonNote;
  return (
    <section className="flex flex-col gap-2">
      <div className={`${readingClass} flex flex-col gap-2`}>
        <h2 className="text-xl font-semibold">{heading}</h2>
        <p className="text-lg">Received by now: {receivedByNowLabel}.</p>
      </div>
      {children}
    </section>
  );
}

function AttendanceDetail({ learner }: { learner: LearnerPerformance }) {
  return (
    <div className={`${readingClass} flex flex-col gap-2 text-lg`}>
      <p>Eligible sessions: {learner.attendance.eligibleSessions}.</p>
      <p>
        Present {learner.attendance.present}, Late {learner.attendance.late}, Absent {learner.attendance.absent}, Excused{" "}
        {learner.attendance.excused}, Unmarked {learner.attendance.unmarked}.
      </p>
      <p>Attendance coverage: {learner.attendance.coverageLabel}.</p>
      <p>Cancelled classes left out: {learner.cancelledLeftOut}.</p>
      <p>Future classes left out: {learner.futureLeftOut}.</p>
    </div>
  );
}
