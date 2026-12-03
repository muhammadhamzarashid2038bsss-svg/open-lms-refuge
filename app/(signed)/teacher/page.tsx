import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PhoneTools } from "@/components/phone-tools";
import { PinResetForm } from "@/components/pin-reset-form";
import { TeacherHome } from "@/components/teacher-home";
import { Shell } from "@/components/ui";
import { ArrowLeftRight, ClipboardCheck, GraduationCap, PenLine, Scale, Smartphone } from "lucide-react";
import { WelcomeBanner } from "@/src/components/ui/welcome-banner";
import { homeToneAt } from "@/src/components/ui/tones";
import { WidgetCard, WidgetLink } from "@/src/components/ui/widget-card";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";

export const instant = false;

export default function TeacherPage() {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading your page…</p>}>
      <TeacherPageContent />
    </Suspense>
  );
}

async function TeacherPageContent() {
  const actor = await getActor();
  const guard = pageGuard(actor, "TEACHER");
  if (!guard.ok) redirect(guard.redirectTo);
  const attendanceTone = homeToneAt("TEACHER", 0);
  const gradebookTone = homeToneAt("TEACHER", 1);
  const recordsTone = homeToneAt("TEACHER", 2);
  const conflictsTone = homeToneAt("TEACHER", 3);
  const handoffTone = homeToneAt("TEACHER", 4);
  return (
    <Shell title="Home" srOnlyTitle>
      <WelcomeBanner
        role="TEACHER"
        name={actor?.displayName ?? "Teacher"}
        lede="You only see subjects assigned to you."
      />
      <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <WidgetCard tone={attendanceTone} title="Attendance" icon={ClipboardCheck}>
          Mark who came, even when the phone is offline.
          <WidgetLink tone={attendanceTone} href="/teacher/attendance">
            Attendance
          </WidgetLink>
        </WidgetCard>
        <WidgetCard tone={gradebookTone} title="Gradebook" icon={GraduationCap}>
          Open a subject to record paper marks.
          <WidgetLink tone={gradebookTone} href="/teacher/gradebook">
            Gradebook
          </WidgetLink>
        </WidgetCard>
        <WidgetCard tone={recordsTone} title="Save a grade or note" icon={PenLine}>
          A save stays on this phone first. It is sent when you ask.
          <WidgetLink tone={recordsTone} href="/teacher/records">
            Save a grade or note
          </WidgetLink>
        </WidgetCard>
        <WidgetCard tone={conflictsTone} title="Conflicts" icon={Scale}>
          Two phones saved different copies. Both are kept.
          <WidgetLink tone={conflictsTone} href="/teacher/conflicts">
            Conflicts
          </WidgetLink>
        </WidgetCard>
        <WidgetCard tone={handoffTone} title="Handoff" icon={ArrowLeftRight}>
          A report is ready when a teacher leaves a section.
          <WidgetLink tone={handoffTone} href="/handoff">
            Handoff reports
          </WidgetLink>
        </WidgetCard>
        <WidgetCard tone="plain" title="This phone" icon={Smartphone}>
          Sign-in ends after 30 minutes with no use, or after 8 hours.
          <WidgetLink tone="plain" href="#this-phone">
            This phone
          </WidgetLink>
        </WidgetCard>
      </div>
      <TeacherHome
        pin={<PinResetForm showCenterCode={false} />}
        phone={actor ? <PhoneTools userId={actor.id} centerId={actor.centerId} /> : null}
      />
    </Shell>
  );
}
