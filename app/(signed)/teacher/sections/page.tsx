import { Suspense } from "react";
import { redirect } from "next/navigation";
import { TeacherSectionList } from "@/components/teacher-section-list";
import { Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listAssignedOfferings } from "@/lib/data/teacher-offerings";

export const instant = false;

export default function TeacherSectionsPage() {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading your subjects…</p>}>
      <TeacherSections />
    </Suspense>
  );
}

async function TeacherSections() {
  const actor = await getActor();
  const guard = pageGuard(actor, "TEACHER");
  if (!guard.ok) redirect(guard.redirectTo);
  const offerings = actor ? await listAssignedOfferings(actor) : [];
  return (
    <Shell title="My sections" lede="Each subject you teach is listed on its own. A shared group does not open every subject.">
      <TeacherSectionList offerings={offerings} mode="sections" />
    </Shell>
  );
}
