import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { LearnerHome } from "@/components/learner-home";
import { PhoneTools } from "@/components/phone-tools";
import { Shell } from "@/components/ui";
import { WelcomeBanner } from "@/src/components/ui/welcome-banner";
import { WidgetCard } from "@/src/components/ui/widget-card";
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
  return (
    <Shell title="Home">
      {record ? (
        <>
          <WelcomeBanner role="STUDENT" name={record.displayName} lede="Your classes and files for this centre." />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <WidgetCard tone="sky" title="Today">
              {today.ok
                ? `${today.classes.length} class${today.classes.length === 1 ? "" : "es"} on the timetable.`
                : today.message}
              <Link className="mt-2 flex min-h-12 items-center underline" href="#today">
                Open today&apos;s classes
              </Link>
            </WidgetCard>
            <WidgetCard tone="mint" title="Sections">
              {sections.length} section{sections.length === 1 ? "" : "s"}.
              <Link className="mt-2 flex min-h-12 items-center underline" href="#sections">
                Open your sections
              </Link>
            </WidgetCard>
            <WidgetCard tone="butter" title="Your record">
              {record.attendanceCount} attendance mark{record.attendanceCount === 1 ? "" : "s"}. {record.gradeCount}{" "}
              grade{record.gradeCount === 1 ? "" : "s"}. These numbers are not a score.
            </WidgetCard>
            <WidgetCard tone="lavender" title="Homework">
              Files you can send from this phone.
              <Link className="mt-2 flex min-h-12 items-center underline" href="/student/homework">
                Homework files
              </Link>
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
        <p className="break-words text-lg">Your learner record could not be opened.</p>
      )}
      {actor ? <PhoneTools userId={actor.id} centerId={actor.centerId} /> : null}
    </Shell>
  );
}
