import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LearnerHome } from "@/components/learner-home";
import { PhoneTools } from "@/components/phone-tools";
import { Shell } from "@/components/ui";
import { BookOpen, CalendarDays, FileText, NotebookPen } from "lucide-react";
import { WelcomeBanner } from "@/src/components/ui/welcome-banner";
import { Alert } from "@/src/components/ui/alert";
import { dashboardCardTones, ROLE_TONE } from "@/src/components/ui/tones";
import { WidgetCard, WidgetLink } from "@/src/components/ui/widget-card";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listLearnerSections } from "@/lib/data/courses";
import { readLearnerRecord } from "@/lib/data/records";
import { listTodayClasses } from "@/lib/data/timetable";

export const instant = false;

export default function StudentPage() {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading your page…</p>}>
      <StudentHome />
    </Suspense>
  );
}

async function StudentHome() {
  const actor = await getActor();
  const guard = pageGuard(actor, "STUDENT");
  if (!guard.ok) redirect(guard.redirectTo);
  const record = actor?.learnerId ? await readLearnerRecord(actor, actor.learnerId) : null;
  const sections = actor ? await listLearnerSections(actor) : [];
  const today = actor ? await listTodayClasses(actor) : { ok: true as const, classes: [] };
  const [todayTone, sectionsTone, recordTone, homeworkTone] = dashboardCardTones(ROLE_TONE.STUDENT, [
    "sky",
    "mint",
    "butter",
    "lavender",
  ]);
  return (
    <Shell title="Home">
      {record ? (
        <>
          <WelcomeBanner role="STUDENT" name={record.displayName} lede="Your classes and files for this centre." />
          <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <WidgetCard tone={todayTone} title="Today" icon={CalendarDays}>
              {today.ok
                ? `${today.classes.length} class${today.classes.length === 1 ? "" : "es"} on the timetable.`
                : today.message}
              <WidgetLink tone={todayTone} href="#today">
                Open today&apos;s classes
              </WidgetLink>
            </WidgetCard>
            <WidgetCard tone={sectionsTone} title="Sections" icon={BookOpen}>
              {sections.length} section{sections.length === 1 ? "" : "s"}.
              <WidgetLink tone={sectionsTone} href="#sections">
                Open your sections
              </WidgetLink>
            </WidgetCard>
            <WidgetCard tone={recordTone} title="Your record" icon={NotebookPen}>
              {record.attendanceCount} attendance mark{record.attendanceCount === 1 ? "" : "s"}. {record.gradeCount}{" "}
              grade{record.gradeCount === 1 ? "" : "s"}. These numbers are not a score.
            </WidgetCard>
            <WidgetCard tone={homeworkTone} title="Homework" icon={FileText}>
              Files you can send from this phone.
              <WidgetLink tone={homeworkTone} href="/student/homework">
                Homework files
              </WidgetLink>
            </WidgetCard>
          </div>
          <LearnerHome
            learnerCode={record.learnerCode}
            attendanceCount={record.attendanceCount}
            gradeCount={record.gradeCount}
            sections={sections}
            today={today}
          />
        </>
      ) : (
        <Alert variant="error" title="Not opened">Your learner record could not be opened.</Alert>
      )}
      {actor ? <PhoneTools userId={actor.id} centerId={actor.centerId} /> : null}
    </Shell>
  );
}
