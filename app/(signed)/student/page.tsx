import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LearnerHome } from "@/components/learner-home";
import { PhoneTools } from "@/components/phone-tools";
import { WeekBoard } from "@/components/week-board";
import { WorkToDoCard } from "@/components/work-to-do";
import { Shell } from "@/components/ui";
import { BookOpen, FileText, NotebookPen } from "lucide-react";
import { WelcomeBanner } from "@/src/components/ui/welcome-banner";
import { Alert } from "@/src/components/ui/alert";
import { dashboardCardTones, ROLE_TONE } from "@/src/components/ui/tones";
import { WidgetCard, WidgetLink } from "@/src/components/ui/widget-card";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listLearnerSections } from "@/lib/data/courses";
import { listLearnerHomework } from "@/lib/data/learner-homework";
import { readLearnerRecord } from "@/lib/data/records";
import { listLearnerWeek, listTodayClasses } from "@/lib/data/timetable";
import type { WorkSource } from "@/lib/lms/work-to-do";

export const instant = false;

type StudentSearch = { week?: string | string[] };

export default function StudentPage({ searchParams }: { searchParams: Promise<StudentSearch> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading your page…</p>}>
      <StudentHome searchParams={searchParams} />
    </Suspense>
  );
}

async function StudentHome({ searchParams }: { searchParams: Promise<StudentSearch> }) {
  const actor = await getActor();
  const guard = pageGuard(actor, "STUDENT");
  if (!guard.ok) redirect(guard.redirectTo);
  const query = await searchParams;
  const weekValue = Array.isArray(query.week) ? (query.week[0] ?? null) : (query.week ?? null);
  // One clock for the due dates and for "today" on the week, so the two
  // widgets cannot disagree during this page load. It is not a ticking timer.
  const nowIso = new Date().toISOString();
  const record = actor?.learnerId ? await readLearnerRecord(actor, actor.learnerId) : null;
  const sections = actor ? await listLearnerSections(actor) : [];
  const today = actor ? await listTodayClasses(actor) : { ok: true as const, classes: [] };
  const homework = actor ? await listLearnerHomework(actor) : null;
  const week = actor ? await listLearnerWeek(actor, weekValue, new Date(nowIso)) : null;
  const [sectionsTone, recordTone, homeworkTone] = dashboardCardTones(ROLE_TONE.STUDENT, [
    "mint",
    "butter",
    "lavender",
  ]);
  // Peach is the orange family, beside the sky greeting. Sections stays mint.
  const [workTone] = dashboardCardTones(ROLE_TONE.STUDENT, ["peach"]);
  const workItems: WorkSource[] = (homework ?? []).map((item) => ({
    id: item.id,
    title: item.title,
    sectionName: item.sectionName,
    courseTitle: item.courseTitle,
    dueAt: item.dueAt,
    submitted: item.serverStatus === "submitted",
  }));
  const timeZone = week && week.ok ? week.timeZone : null;
  return (
    <Shell title="Home" srOnlyTitle>
      {record && actor?.learnerId ? (
        <>
          {/* xl: greeting is two thirds and work is the right-hand third.
              Below that, including a laptop width, work sits under the
              greeting at full width. A phone is the same single column.
              The sidebar stays in the shared frame and is not changed here. */}
          <div className="grid grid-cols-1 items-stretch gap-3 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2">
              <WelcomeBanner role="STUDENT" name={record.displayName} lede="Your classes and files for this centre." />
            </div>
            <div className="min-w-0 xl:col-span-1">
              <WorkToDoCard
                items={workItems}
                timeZone={timeZone}
                nowIso={nowIso}
                tone={workTone}
                owner={{ centerId: actor.centerId, userId: actor.id, learnerId: actor.learnerId }}
              />
            </div>
          </div>
          {week && week.ok ? (
            <WeekBoard
              sessions={week.sessions}
              weekOf={week.weekOf}
              timeZone={week.timeZone}
              previousHref={`/student?week=${week.previousWeek}`}
              nextHref={`/student?week=${week.nextWeek}`}
              nowIso={nowIso}
              todayHref="#today"
              roleTone={ROLE_TONE.STUDENT}
            />
          ) : (
            <Alert variant="error" title="Not opened">
              {week && !week.ok ? week.message : "This week could not be opened."}
            </Alert>
          )}
          <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
