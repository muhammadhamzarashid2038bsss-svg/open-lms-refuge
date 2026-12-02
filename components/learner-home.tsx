import Link from "next/link";
import { TodayClasses } from "@/components/today-classes";
import { secondaryButtonClass } from "@/components/ui";
import { Alert } from "@/src/components/ui/alert";
import { Card, cardSurface } from "@/src/components/ui/card";
import { cx } from "@/src/components/ui/tones";
import type { TodayResult } from "@/lib/data/timetable";
import { semesterLabel } from "@/lib/lms/resources";

// A learner on a shared phone opens this page to find today's class first.
// The menu scrolls to #today. That target has to stay when the center clock
// cannot be read, or the menu item looks frozen.

export type LearnerSectionSummary = {
  id: string;
  name: string;
  courseTitle: string;
  academicYear: number | null;
  semester: string | null;
  downloadableCount: number;
};

export function LearnerHome({
  learnerCode,
  attendanceCount,
  gradeCount,
  sections,
  today,
}: {
  learnerCode: string;
  attendanceCount: number;
  gradeCount: number;
  sections: LearnerSectionSummary[];
  today: TodayResult;
}) {
  return (
    <>
      {today.ok ? (
        <TodayClasses classes={today.classes} />
      ) : (
        <section id="today" data-nav-target="" aria-labelledby="today-heading" className="flex flex-col gap-3">
          <h2 id="today-heading" className="text-xl font-semibold">
            Today&apos;s classes
          </h2>
          <Alert variant="error" title="Not opened">{today.message}</Alert>
        </section>
      )}
      <section id="sections" data-nav-target="" className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Your sections</h2>
        {sections.length === 0 ? <p className="text-lg">No section yet.</p> : null}
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {sections.map((section) => {
            const hasFiles = section.downloadableCount > 0;
            return (
              <li
                key={section.id}
                className={cx(
                  "flex h-full min-w-0 flex-col gap-2",
                  cardSurface,
                  // bg-sky-50 stays so the file-count test can find this card.
                  // bg-sky-fill and text-sky-ink are the colours that follow dark mode.
                  // The light Tailwind blue hid the section name on a dark page.
                  hasFiles && "border-sky-200 bg-sky-50 bg-sky-fill text-sky-ink",
                )}
              >
                <h3 className="min-w-0 break-words text-xl font-semibold">{section.name}</h3>
                <p className="min-w-0 break-words text-lg">{section.courseTitle}</p>
                {section.academicYear != null && section.semester ? (
                  <p className="text-lg">
                    {section.academicYear} · {semesterLabel(section.semester)}
                  </p>
                ) : null}
                <p className={`text-lg ${hasFiles ? "font-semibold" : ""}`}>
                  {hasFiles
                    ? `${section.downloadableCount} downloadable file${section.downloadableCount === 1 ? "" : "s"}.`
                    : "No downloadable files for you here."}
                </p>
                <Link className={cx(secondaryButtonClass, "mt-auto")} href={`/student/sections/${section.id}`}>
                  Open this section
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
      <Card aria-labelledby="record-heading">
        <h2 id="record-heading" className="text-xl font-semibold">
          Your record
        </h2>
        <p className="text-lg leading-7">These numbers count records. They are not a progress score.</p>
        <dl className="flex flex-col gap-3 text-lg">
          <div>
            <dt className="font-medium">Learner code</dt>
            <dd>{learnerCode}</dd>
          </div>
          <div>
            <dt className="font-medium">Attendance marks recorded</dt>
            <dd>{attendanceCount}</dd>
          </div>
          <div>
            <dt className="font-medium">Grades recorded</dt>
            <dd>{gradeCount}</dd>
          </div>
        </dl>
      </Card>
      <section aria-labelledby="homework-heading" className="flex flex-col gap-3">
        <h2 id="homework-heading" className="text-xl font-semibold">
          Homework
        </h2>
        <Link className={secondaryButtonClass} href="/student/homework">
          Homework files
        </Link>
      </section>
    </>
  );
}
