import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AccountList } from "@/components/account-list";
import { DirectorDashboard } from "@/components/director-dashboard";
import { ManageSectionAssignments } from "@/components/manage-section-assignments";
import { PasswordResetForm } from "@/components/password-reset-form";
import { PhoneTools } from "@/components/phone-tools";
import { PinResetForm } from "@/components/pin-reset-form";
import { Notice } from "@/components/notice";
import { LoadingLine } from "@/components/i18n/loading-line";
import { Shell } from "@/components/ui";
import { getTranslator } from "@/lib/i18n/server";
import { ArrowLeftRight, HeartHandshake, NotebookPen, TrendingUp, Users } from "lucide-react";
import { WelcomeBanner } from "@/src/components/ui/welcome-banner";
import { homeToneAt } from "@/src/components/ui/tones";
import { WidgetCard, WidgetLink } from "@/src/components/ui/widget-card";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listTimetableSections } from "@/lib/data/timetable";
import { listReassignmentChoices, listUnstaffedSections } from "@/lib/data/handoff";
import { managedSections } from "@/lib/lms/section-management";
import { listAccounts, readCenterSummary } from "@/lib/data/records";
import { listGuardianDesk } from "@/lib/data/guardians";
import { GuardianManager } from "@/components/guardian-manager";

export const instant = false;

export default async function DirectorPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  return (
    <Suspense fallback={<LoadingLine label="common.loadingPage" />}>
      <DirectorHome searchParams={searchParams} />
    </Suspense>
  );
}

async function DirectorHome({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const notice = (await searchParams).notice;
  const actor = await getActor();
  const guard = pageGuard(actor, "CENTER_DIRECTOR");
  if (!guard.ok) redirect(guard.redirectTo);
  const summary = actor ? await readCenterSummary(actor) : null;
  const accounts = actor ? await listAccounts(actor) : null;
  const guardians = actor ? await listGuardianDesk(actor) : null;
  const staffing = actor ? await listReassignmentChoices(actor) : null;
  const unstaffed = actor ? await listUnstaffedSections(actor) : null;
  const sections = actor ? await listTimetableSections(actor) : [];
  const { t } = await getTranslator();
  const learnersTone = homeToneAt("CENTER_DIRECTOR", 0);
  const performanceTone = homeToneAt("CENTER_DIRECTOR", 1);
  const checkInsTone = homeToneAt("CENTER_DIRECTOR", 2);
  const notesTone = homeToneAt("CENTER_DIRECTOR", 3);
  const handoffTone = homeToneAt("CENTER_DIRECTOR", 4);
  return (
    <Shell title={summary?.name ?? t("home.director.centerHome")} lede={t("home.director.onlyThisCenter")}>
      <WelcomeBanner
        role="CENTER_DIRECTOR"
        name={actor?.displayName ?? t("home.director.fallbackName")}
        lede={summary ? summary.name : t("home.director.onlyThisCenter")}
        chip={summary?.code}
      />
      {summary ? (
        <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <WidgetCard tone={learnersTone} title={t("role.STUDENT")} icon={Users}>
            {summary.learnerCount === 1
              ? t("home.director.learnersOne", { count: summary.learnerCount })
              : t("home.director.learnersMany", { count: summary.learnerCount })}
            <WidgetLink tone={learnersTone} href="#people">
              {t("nav.director.people")}
            </WidgetLink>
          </WidgetCard>
          <WidgetCard tone={performanceTone} title={t("nav.director.performance")} icon={TrendingUp}>
            {t("home.director.performanceBody", {
              learners:
                summary.learnerCount === 1
                  ? t("attendance.learnersOne", { count: summary.learnerCount })
                  : t("attendance.learnersMany", { count: summary.learnerCount }),
              sections:
                summary.sectionCount === 1
                  ? t("home.director.sectionOne", { count: summary.sectionCount })
                  : t("home.director.sectionMany", { count: summary.sectionCount }),
            })}
            <WidgetLink tone={performanceTone} href="/director/performance">
              {t("nav.director.performance")}
            </WidgetLink>
          </WidgetCard>
          <WidgetCard tone={checkInsTone} title={t("nav.director.check-ins")} icon={HeartHandshake}>
            {t("home.director.checkInsBody")}
            <WidgetLink tone={checkInsTone} href="/director/check-ins">
              {t("nav.director.check-ins")}
            </WidgetLink>
          </WidgetCard>
          <WidgetCard tone={notesTone} title={t("nav.director.notes")} icon={NotebookPen}>
            {t("home.director.notesBody")}
            <WidgetLink tone={notesTone} href="/director/notes">
              {t("nav.director.notes")}
            </WidgetLink>
          </WidgetCard>
          <WidgetCard tone={handoffTone} title={t("nav.director.handoff")} icon={ArrowLeftRight}>
            {t("home.director.handoffBody")}
            <WidgetLink tone={handoffTone} href="/handoff">
              {t("nav.director.handoff")}
            </WidgetLink>
          </WidgetCard>
        </div>
      ) : null}
      <DirectorDashboard
        summary={
          summary
            ? {
                name: summary.name,
                learnerCount: summary.learnerCount,
                sectionCount: summary.sectionCount,
                code: summary.code,
              }
            : null
        }
        notice={notice ? <Notice fromQuery tone="info">{notice}</Notice> : null}
        sections={sections.map((section) => ({
          id: section.id,
          name: section.name,
          courseTitle: section.course.title,
        }))}
        people={
          <>
            {staffing && unstaffed ? (
              <ManageSectionAssignments
                sections={managedSections(staffing.sections, unstaffed.sections, false)}
                teachers={staffing.teachers}
                blankHint="Choose the teacher who is taking over. If you leave that blank, you receive the report. The app does not guess a teacher."
                blankOptionLabel="No incoming teacher — send the report to me"
              />
            ) : null}
            <PinResetForm showCenterCode={false} />
            <PasswordResetForm />
            {accounts ? (
              <AccountList
                accounts={accounts}
                incomingTeachers={staffing?.teachers ?? []}
                blankIncomingLabel="No incoming teacher — send the reports to me"
                fallbackText="If you do not choose anyone, you receive the reports. The app does not guess."
                emptyTeacherText="No other active teacher is at this centre yet. Leave the choice blank and you will receive the reports."
              />
            ) : null}
            {guardians ? <GuardianManager desk={guardians} /> : null}
          </>
        }
        phone={actor ? <PhoneTools userId={actor.id} centerId={actor.centerId} /> : null}
      />
    </Shell>
  );
}
