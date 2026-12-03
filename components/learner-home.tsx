import Link from "next/link";
import { FileText, PenLine, Smartphone } from "lucide-react";
import { secondaryButtonClass } from "@/components/ui";
import { cardSurface } from "@/src/components/ui/card";
import { dashboardCardTones, ROLE_TONE, cx } from "@/src/components/ui/tones";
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
  const [homeworkTone, recordTone, phoneTone] = dashboardCardTones(ROLE_TONE.STUDENT, ["peach", "butter", "mint"]);
  // The code is a chip on the greeting. A stacked list here made this card
  // about twice as tall as the others, and their buttons sat in the empty space.
  const attendanceLabel = `${attendanceCount} attendance mark${attendanceCount === 1 ? "" : "s"}`;
  const gradeLabel = `${gradeCount} grade${gradeCount === 1 ? "" : "s"}`;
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
          <p className="grid grid-cols-2 gap-2">
            <span className="rounded-lg bg-card px-2 py-1.5 text-sm font-medium leading-snug text-ink">{attendanceLabel}</span>
            <span className="rounded-lg bg-card px-2 py-1.5 text-sm font-medium leading-snug text-ink">{gradeLabel}</span>
          </p>
          <p className="text-sm leading-snug text-muted">These numbers are not a score.</p>
        </WidgetCard>
        <WidgetCard tone={phoneTone} title="This phone" icon={Smartphone}>
          Sign-in ends after 30 minutes with no use, or after 8 hours.
          <WidgetLink tone={phoneTone} href="#this-phone">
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
                  // bg-sky-50 stays so the file-count test can find this card.
                  // bg-sky-fill and text-sky-ink are the colours that follow dark mode.
                  // The light Tailwind blue hid the section name on a dark page.
                  hasFiles && "border-sky-200 bg-sky-50 bg-sky-fill text-sky-ink",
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
