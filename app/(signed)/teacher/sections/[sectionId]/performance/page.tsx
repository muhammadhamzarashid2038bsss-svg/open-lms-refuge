import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listAssignedOfferings } from "@/lib/data/teacher-offerings";

export const instant = false;

export default function TeacherPerformancePage({ params }: { params: Promise<{ sectionId: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading performance…</p>}>
      <TeacherPerformance params={params} />
    </Suspense>
  );
}

async function TeacherPerformance({ params }: { params: Promise<{ sectionId: string }> }) {
  const { sectionId } = await params;
  const actor = await getActor();
  const guard = pageGuard(actor, "TEACHER");
  if (!guard.ok) redirect(guard.redirectTo);
  const offerings = actor ? (await listAssignedOfferings(actor)).filter((offering) => offering.sectionId === sectionId) : [];
  if (offerings.length === 1) redirect(`/teacher/offerings/${offerings[0].id}/performance`);
  redirect("/teacher/sections");
  return null;
}
