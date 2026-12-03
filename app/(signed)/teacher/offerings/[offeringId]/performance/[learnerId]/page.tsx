import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LearnerPerformanceView } from "@/components/performance-dashboard";
import { Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { loadLearnerPerformance } from "@/lib/data/dashboard";
import { readAssignedOffering } from "@/lib/data/teacher-offerings";

export const instant = false;

export default function OfferingLearnerPerformancePage({
  params,
}: {
  params: Promise<{ offeringId: string; learnerId: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading learner performance…</p>}>
      <OfferingLearner params={params} />
    </Suspense>
  );
}

async function OfferingLearner({ params }: { params: Promise<{ offeringId: string; learnerId: string }> }) {
  const { offeringId, learnerId } = await params;
  const actor = await getActor();
  const guard = pageGuard(actor, "TEACHER");
  if (!guard.ok) redirect(guard.redirectTo);
  const offering = actor ? await readAssignedOffering(actor, offeringId) : null;
  if (!actor || !offering) redirect("/teacher/sections");
  const scoped = { ...actor, assignedOfferingIds: [offering.id], assignedSectionIds: [offering.sectionId] };
  const page = await loadLearnerPerformance(scoped, offering.sectionId, learnerId);
  if (!page) redirect(`/teacher/offerings/${offering.id}/performance`);
  return (
    <Shell
      wide="performance"
      title={page.learner.displayName}
      lede={`${offering.label}. Settled marks, file submissions, and attendance for this learner.`}
      backHref={`/teacher/offerings/${offering.id}/performance`}
      backLabel="Back to this subject"
    >
      <LearnerPerformanceView
        sectionName={page.sectionName}
        courseTitle={offering.courseTitle}
        learner={page.learner}
      />
    </Shell>
  );
}
