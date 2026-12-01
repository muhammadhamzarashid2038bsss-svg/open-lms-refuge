import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AccountList } from "@/components/account-list";
import { AdminDashboard } from "@/components/admin-dashboard";
import { PasswordResetForm } from "@/components/password-reset-form";
import { PhoneTools } from "@/components/phone-tools";
import { PinResetForm } from "@/components/pin-reset-form";
import { ManageSectionAssignments } from "@/components/manage-section-assignments";
import { Notice } from "@/components/notice";
import { Shell } from "@/components/ui";
import { WelcomeBanner } from "@/src/components/ui/welcome-banner";
import { WidgetCard } from "@/src/components/ui/widget-card";
import Link from "next/link";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listReassignmentChoices, listUnstaffedSections } from "@/lib/data/handoff";
import { managedSections } from "@/lib/lms/section-management";
import { listAccounts } from "@/lib/data/records";

export const instant = false;

export default function AdminPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading your page…</p>}>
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
  return (
    <Shell
      title="Account management"
      lede="Admins manage accounts. Grades, notes, and handoff packs stay with teachers and the director."
    >
      <WelcomeBanner
        role="ADMIN"
        name={actor?.displayName ?? "Administrator"}
        lede="Accounts and sections. Grades and notes stay with teachers and the director."
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <WidgetCard tone="teal" title="Accounts">
          {accounts ? `${accounts.length} account${accounts.length === 1 ? "" : "s"} you can see.` : "Accounts are loading."}
          <Link className="mt-2 flex min-h-12 items-center underline" href="#accounts">
            Open accounts
          </Link>
        </WidgetCard>
        <WidgetCard tone="peach" title="Sections">
          Reassign a section when a teacher leaves.
          <Link className="mt-2 flex min-h-12 items-center underline" href="#sections">
            Open sections
          </Link>
        </WidgetCard>
        <WidgetCard tone="sky" title="Audit">
          Who viewed or changed a record.
          <Link className="mt-2 flex min-h-12 items-center underline" href="/audit">
            Open the audit log
          </Link>
        </WidgetCard>
        <WidgetCard tone="mint" title="Export">
          An aggregate report for a chosen centre.
          <Link className="mt-2 flex min-h-12 items-center underline" href="/export">
            Open grant export
          </Link>
        </WidgetCard>
      </div>
      <AdminDashboard
        notice={notice ? <Notice tone="info">{notice}</Notice> : null}
        sections={
          staffing && unstaffed ? (
            <div className="rounded-lg border-2 border-zinc-950 bg-white p-4">
              <ManageSectionAssignments
                sections={managedSections(staffing.sections, unstaffed.sections, true)}
                teachers={staffing.teachers}
                blankHint="Choose the teacher who is taking over. If you leave that blank, the report goes to the centre director only when that centre has exactly one active director. If it has none, or more than one, this change is refused. The app does not guess a teacher."
                blankOptionLabel="No incoming teacher — only when this centre has one director"
              />
            </div>
          ) : null
        }
        accounts={
          <>
            <div className="rounded-lg border-2 border-zinc-950 bg-zinc-50 p-4">
              <PinResetForm showCenterCode />
            </div>
            <div className="rounded-lg border-2 border-zinc-950 bg-zinc-50 p-4">
              <PasswordResetForm />
            </div>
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
