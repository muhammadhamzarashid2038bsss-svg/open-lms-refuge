import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AccountList } from "@/components/account-list";
import { AdminDashboard } from "@/components/admin-dashboard";
import { PasswordResetForm } from "@/components/password-reset-form";
import { PhoneTools } from "@/components/phone-tools";
import { PinResetForm } from "@/components/pin-reset-form";
import { ManageSectionAssignments } from "@/components/manage-section-assignments";
import { Notice } from "@/components/notice";
import { LoadingLine } from "@/components/i18n/loading-line";
import { Shell } from "@/components/ui";
import { getTranslator } from "@/lib/i18n/server";
import { Download, Library, ScrollText, Users } from "lucide-react";
import { WelcomeBanner } from "@/src/components/ui/welcome-banner";
import { homeToneAt } from "@/src/components/ui/tones";
import { WidgetCard, WidgetLink } from "@/src/components/ui/widget-card";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listReassignmentChoices, listUnstaffedSections } from "@/lib/data/handoff";
import { managedSections } from "@/lib/lms/section-management";
import { listAccounts } from "@/lib/data/records";

export const instant = false;

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  return (
    <Suspense fallback={<LoadingLine label="common.loadingPage" />}>
      <AdminHome searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminHome({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const notice = (await searchParams).notice;
  const actor = await getActor();
  const guard = pageGuard(actor, "ADMIN");
  if (!guard.ok) redirect(guard.redirectTo);
  const accounts = actor ? await listAccounts(actor) : null;
  const staffing = actor ? await listReassignmentChoices(actor) : null;
  const unstaffed = actor ? await listUnstaffedSections(actor) : null;
  const { t } = await getTranslator();
  const accountsTone = homeToneAt("ADMIN", 0);
  const coursesTone = homeToneAt("ADMIN", 1);
  const auditTone = homeToneAt("ADMIN", 2);
  const exportTone = homeToneAt("ADMIN", 3);
  return (
    <Shell title={t("home.admin.title")} lede={t("home.admin.lede")}>
      <WelcomeBanner
        role="ADMIN"
        name={actor?.displayName ?? t("home.admin.fallbackName")}
        lede={t("home.admin.banner")}
      />
      <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <WidgetCard tone={accountsTone} title={t("nav.admin.accounts")} icon={Users}>
          {accounts
            ? accounts.length === 1
              ? t("home.admin.accountsOne", { count: accounts.length })
              : t("home.admin.accountsMany", { count: accounts.length })
            : t("home.admin.accountsLoading")}
          <WidgetLink tone={accountsTone} href="#accounts">
            {t("nav.admin.accounts")}
          </WidgetLink>
        </WidgetCard>
        <WidgetCard tone={coursesTone} title={t("nav.admin.courses")} icon={Library}>
          {t("home.admin.coursesBody")}
          <WidgetLink tone={coursesTone} href="/courses">
            {t("nav.admin.courses")}
          </WidgetLink>
        </WidgetCard>
        <WidgetCard tone={auditTone} title={t("nav.admin.audit")} icon={ScrollText}>
          {t("home.admin.auditBody")}
          <WidgetLink tone={auditTone} href="/audit">
            {t("nav.admin.audit")}
          </WidgetLink>
        </WidgetCard>
        <WidgetCard tone={exportTone} title={t("nav.admin.export")} icon={Download}>
          {t("home.admin.exportBody")}
          <WidgetLink tone={exportTone} href="/export">
            {t("nav.admin.export")}
          </WidgetLink>
        </WidgetCard>
      </div>
      <AdminDashboard
        notice={notice ? <Notice fromQuery tone="info">{notice}</Notice> : null}
        sections={
          staffing && unstaffed ? (
            <ManageSectionAssignments
              sections={managedSections(staffing.sections, unstaffed.sections, true)}
              teachers={staffing.teachers}
              blankHint="Choose the teacher who is taking over. If you leave that blank, the report goes to the centre director only when that centre has exactly one active director. If it has none, or more than one, this change is refused. The app does not guess a teacher."
              blankOptionLabel="No incoming teacher — only when this centre has one director"
            />
          ) : null
        }
        accounts={
          <>
            <PinResetForm showCenterCode />
            <PasswordResetForm />
            {accounts ? (
              <AccountList
                accounts={accounts}
                incomingTeachers={staffing?.teachers ?? []}
                blankIncomingLabel="No incoming teacher — only when this centre has one director"
                fallbackText="If you do not choose anyone, the reports go to the centre director only when that centre has exactly one active director. If it has none, or more than one, name a teacher or ask a director of that centre to switch the account off. The app does not guess."
                emptyTeacherText="No other active teacher is at this centre yet. Leave the choice blank only when the centre has exactly one active director."
              />
            ) : null}
          </>
        }
        phone={actor ? <PhoneTools userId={actor.id} centerId={actor.centerId} /> : null}
      />
    </Shell>
  );
}
