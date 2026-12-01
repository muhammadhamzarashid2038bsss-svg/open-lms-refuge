import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PhoneTools } from "@/components/phone-tools";
import { PinResetForm } from "@/components/pin-reset-form";
import { TeacherHome } from "@/components/teacher-home";
import { Shell } from "@/components/ui";
import { ArrowLeftRight, ClipboardCheck, GraduationCap, Scale } from "lucide-react";
import { WelcomeBanner } from "@/src/components/ui/welcome-banner";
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
  return (
    <Shell title="Home">
      <WelcomeBanner
        role="TEACHER"
        name={actor?.displayName ?? "Teacher"}
        lede="You only see sections assigned to you."
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <WidgetCard tone="lavender" title="Attendance" icon={ClipboardCheck}>
          Mark who came, even when the phone is offline.
          <WidgetLink tone="lavender" href="/teacher/attendance">
            Take attendance
          </WidgetLink>
        </WidgetCard>
        <WidgetCard tone="sky" title="Gradebook" icon={GraduationCap}>
          Open a section to record paper marks.
          <WidgetLink tone="sky" href="/teacher/gradebook">
            Open the gradebook
          </WidgetLink>
        </WidgetCard>
        <WidgetCard tone="peach" title="Conflicts" icon={Scale}>
          Two phones saved different copies. Both are kept.
          <WidgetLink tone="peach" href="/teacher/conflicts">
            Review conflicts
          </WidgetLink>
        </WidgetCard>
        <WidgetCard tone="mint" title="Handoff" icon={ArrowLeftRight}>
          A report is ready when a teacher leaves a section.
          <WidgetLink tone="mint" href="/handoff">
            Handoff reports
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
