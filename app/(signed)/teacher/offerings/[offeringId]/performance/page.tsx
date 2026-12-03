import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SectionPerformanceView } from "@/components/performance-dashboard";
import { Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { loadSectionPerformance } from "@/lib/data/dashboard";
import { readAssignedOffering } from "@/lib/data/teacher-offerings";

export const instant = false;

export default function OfferingPerformancePage({ params }: { params: Promise<{ offeringId: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading performance…</p>}>
      <OfferingPerformance params={params} />
    </Suspense>
  );
}

async function OfferingPerformance({ params }: { params: Promise<{ offeringId: string }> }) {
  const { offeringId } = await params;
  const actor = await getActor();
  const guard = pageGuard(actor, "TEACHER");
  if (!guard.ok) redirect(guard.redirectTo);
  const offering = actor ? await readAssignedOffering(actor, offeringId) : null;
  if (!actor || !offering) redirect("/teacher/sections");
  // The dashboard reads every offering on the actor. This copy names only the
  // subject the teacher opened, so the other subject in the same group stays out.
  const scoped = { ...actor, assignedOfferingIds: [offering.id], assignedSectionIds: [offering.sectionId] };
  const model = await loadSectionPerformance(scoped, offering.sectionId);
  if (!model) redirect("/teacher/sections");
  return (
    <Shell
      wide="performance"
      title={`${offering.label} performance`}
      lede="Grades, files, and attendance stay in separate columns."
      backHref={`/teacher/offerings/${offering.id}`}
      backLabel="Back to this subject"
    >
      <SectionPerformanceView
        model={model}
        learnerHref={(learnerId) => `/teacher/offerings/${offering.id}/performance/${learnerId}`}
      />
    </Shell>
  );
}
