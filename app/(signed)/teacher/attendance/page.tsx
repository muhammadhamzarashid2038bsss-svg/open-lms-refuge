import { Suspense } from "react";
import { redirect } from "next/navigation";
import { TeacherSectionList } from "@/components/teacher-section-list";
import { Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listAssignedOfferings } from "@/lib/data/teacher-offerings";

export const instant = false;

export default function TeacherAttendancePage() {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading attendance…</p>}>
      <TeacherAttendance />
    </Suspense>
  );
}

async function TeacherAttendance() {
  const actor = await getActor();
  const guard = pageGuard(actor, "TEACHER");
  if (!guard.ok) redirect(guard.redirectTo);
  const offerings = actor ? await listAssignedOfferings(actor) : [];
  return (
    <Shell title="Attendance" lede="Choose a subject. Only that subject's classes are opened.">
      <TeacherSectionList offerings={offerings} mode="attendance" />
    </Shell>
  );
}
