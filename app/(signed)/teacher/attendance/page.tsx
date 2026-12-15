import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoadingLine } from "@/components/i18n/loading-line";
import { TeacherSectionList } from "@/components/teacher-section-list";
import { Shell } from "@/components/ui";
import { getTranslator } from "@/lib/i18n/server";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listAssignedOfferings } from "@/lib/data/teacher-offerings";

export const instant = false;

export default async function TeacherAttendancePage() {
  return (
    <Suspense fallback={<LoadingLine label="page.attendance.loading" />}>
      <TeacherAttendance />
    </Suspense>
  );
}

async function TeacherAttendance() {
  const actor = await getActor();
  const guard = pageGuard(actor, "TEACHER");
  if (!guard.ok) redirect(guard.redirectTo);
  const { t } = await getTranslator();
  const offerings = actor ? await listAssignedOfferings(actor) : [];
  return (
    <Shell title={t("page.attendance.title")} lede={t("page.attendance.lede")}>
      <TeacherSectionList offerings={offerings} mode="attendance" />
    </Shell>
  );
}
