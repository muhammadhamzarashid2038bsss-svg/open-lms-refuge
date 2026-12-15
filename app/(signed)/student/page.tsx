import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LearnerHome } from "@/components/learner-home";
import { PhoneTools } from "@/components/phone-tools";
import { WeekBoard } from "@/components/week-board";
import { WorkToDoCard } from "@/components/work-to-do";
import { LoadingLine } from "@/components/i18n/loading-line";
import { Shell } from "@/components/ui";
import { getTranslator } from "@/lib/i18n/server";
import { WelcomeBanner } from "@/src/components/ui/welcome-banner";
import { Alert } from "@/src/components/ui/alert";
import { homeToneAt, ROLE_TONE } from "@/src/components/ui/tones";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listLearnerSections } from "@/lib/data/courses";
import { listLearnerHomework } from "@/lib/data/learner-homework";
import { readLearnerRecord } from "@/lib/data/records";
import { listLearnerWeek } from "@/lib/data/timetable";
import type { WorkSource } from "@/lib/lms/work-to-do";

export const instant = false;

type StudentSearch = { week?: string | string[] };

export default async function StudentPage({ searchParams }: { searchParams: Promise<StudentSearch> }) {
  return (
    <Suspense fallback={<LoadingLine label="common.loadingPage" />}>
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
  const homework = actor ? await listLearnerHomework(actor) : null;
  const week = actor ? await listLearnerWeek(actor, weekValue, new Date(nowIso)) : null;
  const workTone = homeToneAt("STUDENT", 0);
  const workItems: WorkSource[] = (homework ?? []).map((item) => ({
    id: item.id,
    title: item.title,
    sectionName: item.sectionName,
    courseTitle: item.courseTitle,
    dueAt: item.dueAt,
    submitted: item.serverStatus === "submitted",
  }));
  const { t } = await getTranslator();
  const timeZone = week && week.ok ? week.timeZone : null;
  return (
    <Shell title={t("nav.student.home")} srOnlyTitle>
      {record && actor?.learnerId ? (
        <>
          {/* From 1024px the greeting is two thirds and work is the right-hand
              third, and the two share one height. Below that they stack.
              The gap is 12px so a phone does not lose the week under the fold. */}
          <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-3 lg:items-stretch">
            <div className="flex min-w-0 lg:col-span-2 lg:h-full">
              <WelcomeBanner
                role="STUDENT"
                name={record.displayName}
                lede={t("home.student.lede")}
                chip={record.learnerCode}
                chipLabel={t("common.learnerCode")}
              />
            </div>
            <div className="min-w-0 lg:col-span-1">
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
              roleTone={ROLE_TONE.STUDENT}
            />
          ) : (
            <Alert variant="error" title="Not opened">
              {week && !week.ok ? week.message : "This week could not be opened."}
            </Alert>
          )}
          <LearnerHome
            learnerCode={record.learnerCode}
            attendanceCount={record.attendanceCount}
            gradeCount={record.gradeCount}
            sections={sections}
          />
        </>
      ) : (
        <Alert variant="error" title="Not opened">Your learner record could not be opened.</Alert>
      )}
      {actor ? <PhoneTools userId={actor.id} centerId={actor.centerId} /> : null}
    </Shell>
  );
}
