import Link from "next/link";
import { FileText, PenLine, Smartphone } from "lucide-react";
import { secondaryButtonClass } from "@/components/ui";
import { cardSurface } from "@/src/components/ui/card";
import { homeToneAt, toneClasses, cx } from "@/src/components/ui/tones";
import { WidgetCard, WidgetLink } from "@/src/components/ui/widget-card";
import { semesterLabel } from "@/lib/lms/resources";

// The weekly timetable on the home page is the learner's schedule. A second
// "today" list repeated the same classes and made a shared phone longer to scroll.
// Homework, the record, and this phone sit above the section list. "My sections"
// in the menu scrolls to "Your sections" below. There is no sections widget.

export type LearnerSectionSummary = {
  id: string;
  name: string;
  courseTitle: string;
  academicYear: number | null;
  semester: string | null;
  downloadableCount: number;
  activeOfferings?: { id: string; courseTitle: string }[];
};

export function LearnerHome({
  attendanceCount,
  gradeCount,
  sections,
}: {
  /// The greeting shows this code as a chip. This card does not repeat it.
  learnerCode: string;
  attendanceCount: number;
  gradeCount: number;
  sections: LearnerSectionSummary[];
}) {
  // Same order as the learner home helper: 0 is Work to do on the page,
  // then homework, the record, and one shared colour for every section card.
  // This phone stays a plain white card so it does not take a pastel.
  const homeworkTone = homeToneAt("STUDENT", 1);
  const recordTone = homeToneAt("STUDENT", 2);
  const sectionTone = homeToneAt("STUDENT", 3);
  const sectionColors = toneClasses[sectionTone];
  const attendancePhrase = `${attendanceCount} attendance mark${attendanceCount === 1 ? "" : "s"}`;
  const gradePhrase = `${gradeCount} grade${gradeCount === 1 ? "" : "s"}`;
  return (
    <>
      <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <WidgetCard tone={homeworkTone} title="Homework" icon={FileText}>
          Files you can send from this phone
          <WidgetLink tone={homeworkTone} href="/student/homework">
            Homework files
          </WidgetLink>
        </WidgetCard>
        <WidgetCard tone={recordTone} title="Your record" icon={PenLine}>
          <div className="flex h-full flex-1 flex-col">
            <div className="grid flex-1 grid-cols-2 items-stretch gap-2 max-[319px]:grid-cols-1">
              <p className="flex h-full flex-col justify-center rounded-xl bg-white/70 p-3 dark:bg-white/10">
                <span className="sr-only">{attendancePhrase}</span>
                <span aria-hidden="true" className="text-3xl font-semibold leading-none">
                  {attendanceCount}
                </span>
                <span aria-hidden="true" className="mt-1 text-sm leading-snug">
                  attendance marks
                </span>
              </p>
              <p className="flex h-full flex-col justify-center rounded-xl bg-white/70 p-3 dark:bg-white/10">
                <span className="sr-only">{gradePhrase}</span>
                <span aria-hidden="true" className="text-3xl font-semibold leading-none">
                  {gradeCount}
                </span>
                <span aria-hidden="true" className="mt-1 text-sm leading-snug">
                  grades
                </span>
              </p>
            </div>
            <p className="mt-3 text-sm leading-snug">These numbers are not a score.</p>
          </div>
        </WidgetCard>
        <WidgetCard tone="plain" title="This phone" icon={Smartphone}>
          Sign-in ends after 30 minutes with no use, or after 8 hours.
          <WidgetLink tone="plain" href="#this-phone">
            This phone
          </WidgetLink>
        </WidgetCard>
      </div>
      <section id="sections" data-nav-target="" className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Your sections</h2>
        {sections.length === 0 ? (
          <p className="text-lg">You are not enrolled in a group right now. Ask your centre director if this looks wrong.</p>
        ) : null}
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {sections.map((section) => {
            const hasFiles = section.downloadableCount > 0;
            return (
              <li
                key={section.id}
                className={cx(
                  "flex h-full min-w-0 flex-col gap-2",
                  cardSurface,
                  // Every section card shares one tone, different from the banner and the widgets.
                  // bg-sky-50 stays only on a card that has files, so the file-count test can find it.
                  // The important fill is the colour that actually shows, including in dark mode.
                  sectionColors.fillImportant,
                  sectionColors.ink,
                  sectionColors.border,
                  hasFiles && "bg-sky-50",
                )}
              >
                <h3 className="min-w-0 break-words text-xl font-semibold">{section.name}</h3>
                {section.activeOfferings && section.activeOfferings.length > 1 ? (
                  <ul className="flex flex-col gap-1">
                    {section.activeOfferings.map((offering) => (
                      <li key={offering.id}>
                        <Link className="text-lg underline" href={`/student/offerings/${offering.id}`}>
                          {offering.courseTitle}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="min-w-0 break-words text-lg">{section.courseTitle}</p>
                )}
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
    </>
  );
}
