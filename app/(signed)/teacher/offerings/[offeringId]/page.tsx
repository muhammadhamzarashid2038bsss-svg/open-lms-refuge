import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AddResourceForm } from "@/components/course-forms";
import { ResourceList } from "@/components/resource-list";
import { Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { readAssignedOffering } from "@/lib/data/teacher-offerings";
import { secondaryButtonClass } from "@/components/ui";

export const instant = false;

export default function TeacherOfferingPage({ params }: { params: Promise<{ offeringId: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading this subject…</p>}>
      <TeacherOffering params={params} />
    </Suspense>
  );
}

async function TeacherOffering({ params }: { params: Promise<{ offeringId: string }> }) {
  const { offeringId } = await params;
  const actor = await getActor();
  const guard = pageGuard(actor, "TEACHER");
  if (!guard.ok) redirect(guard.redirectTo);
  const offering = actor ? await readAssignedOffering(actor, offeringId) : null;
  if (!offering) redirect("/teacher/sections");
  return (
    <Shell title={offering.label} lede="Materials and teaching tools for this subject only.">
      <p className="text-lg">
        <Link className="underline" href="/teacher/sections">
          Back to my subjects
        </Link>
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Link className={secondaryButtonClass} href={`/sections/${offering.sectionId}/timetable?offeringId=${offering.id}`}>
          Timetable and attendance
        </Link>
        <Link className={secondaryButtonClass} href={`/teacher/offerings/${offering.id}/gradebook`}>
          Gradebook
        </Link>
        <Link className={secondaryButtonClass} href={`/teacher/offerings/${offering.id}/performance`}>
          Performance
        </Link>
      </div>
      <ResourceList
        resources={offering.resources}
        downloadableCount={offering.downloadableCount}
        manage
        courseId={offering.courseId}
      />
      <AddResourceForm courseId={offering.courseId} sections={[]} allowWholeCourse={false} offeringId={offering.id} />
    </Shell>
  );
}
