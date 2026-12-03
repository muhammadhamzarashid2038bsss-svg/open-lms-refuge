import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CreateAssignmentForm } from "@/components/assignment-form";
import { SectionGradebook } from "@/components/section-gradebook";
import { Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { loadSectionGradebook } from "@/lib/data/assignments";
import { readAssignedOffering } from "@/lib/data/teacher-offerings";

export const instant = false;

export default function OfferingGradebookPage({ params }: { params: Promise<{ offeringId: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading gradebook…</p>}>
      <OfferingGradebook params={params} />
    </Suspense>
  );
}

async function OfferingGradebook({ params }: { params: Promise<{ offeringId: string }> }) {
  const { offeringId } = await params;
  const actor = await getActor();
  const guard = pageGuard(actor, "TEACHER");
  if (!guard.ok) redirect(guard.redirectTo);
  const offering = actor ? await readAssignedOffering(actor, offeringId) : null;
  const book = actor && offering ? await loadSectionGradebook(actor, offering.sectionId, offering.id) : null;
  if (!actor || !offering || !book) redirect("/teacher/gradebook");
  return (
    <Shell
      wide
      title={`${offering.label} gradebook`}
      lede="Each learner is listed with this subject's assignments. A save stays on this phone first."
    >
      <p className="text-lg">
        <Link className="underline" href="/teacher/gradebook">
          Back to subjects
        </Link>
      </p>
      <SectionGradebook centerId={actor.centerId} userId={actor.id} book={book} />
      <CreateAssignmentForm sectionId={offering.sectionId} offeringId={offering.id} />
    </Shell>
  );
}
