import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listAssignedOfferings } from "@/lib/data/teacher-offerings";

export const instant = false;

export default function TeacherLearnerPerformancePage({
  params,
}: {
  params: Promise<{ sectionId: string; learnerId: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading learner performance…</p>}>
      <TeacherLearner params={params} />
    </Suspense>
  );
}

async function TeacherLearner({ params }: { params: Promise<{ sectionId: string; learnerId: string }> }) {
  const { sectionId, learnerId } = await params;
  const actor = await getActor();
  const guard = pageGuard(actor, "TEACHER");
  if (!guard.ok) redirect(guard.redirectTo);
  const offerings = actor ? (await listAssignedOfferings(actor)).filter((offering) => offering.sectionId === sectionId) : [];
  if (offerings.length === 1) redirect(`/teacher/offerings/${offerings[0].id}/performance/${learnerId}`);
  redirect("/teacher/sections");
  return null;
}
