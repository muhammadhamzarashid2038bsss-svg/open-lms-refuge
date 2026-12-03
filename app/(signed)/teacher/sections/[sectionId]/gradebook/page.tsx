import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listAssignedOfferings } from "@/lib/data/teacher-offerings";

export const instant = false;

// Older links named only the learner group. Open the subject when this teacher
// has exactly one there. Two subjects must be chosen from the list so marks
// are not mixed.
export default function GradebookPage({ params }: { params: Promise<{ sectionId: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading gradebook…</p>}>
      <Gradebook params={params} />
    </Suspense>
  );
}

async function Gradebook({ params }: { params: Promise<{ sectionId: string }> }) {
  const { sectionId } = await params;
  const actor = await getActor();
  const guard = pageGuard(actor, "TEACHER");
  if (!guard.ok) redirect(guard.redirectTo);
  const offerings = actor ? (await listAssignedOfferings(actor)).filter((offering) => offering.sectionId === sectionId) : [];
  if (offerings.length === 1) redirect(`/teacher/offerings/${offerings[0].id}/gradebook`);
  redirect("/teacher/gradebook");
  return null;
}
