import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CreateOfferingForm } from "@/components/manage-forms";
import { Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { homeForRole } from "@/lib/auth/permissions";
import { listCourses } from "@/lib/data/courses";
import { listLearnerGroups } from "@/lib/data/learner-groups";

export const instant = false;

export default function NewOfferingPage({
  searchParams,
}: {
  searchParams: Promise<{ courseId?: string; sectionId?: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading…</p>}>
      <NewOffering searchParams={searchParams} />
    </Suspense>
  );
}

async function NewOffering({ searchParams }: { searchParams: Promise<{ courseId?: string; sectionId?: string }> }) {
  const actor = await getActor();
  if (!actor) redirect("/");
  if (actor.role !== "CENTER_DIRECTOR" && actor.role !== "ADMIN") redirect(homeForRole(actor.role));
  const query = await searchParams;
  const courses = (await listCourses(actor)) ?? [];
  const groups = (await listLearnerGroups(actor)) ?? [];
  return (
    <Shell title="New offering" lede="Choose a subject and a learner group that already exist.">
      <p className="text-lg">
        <Link className="underline" href="/offerings">
          All offerings
        </Link>
      </p>
      {courses.length === 0 || groups.length === 0 ? (
        <p className="text-lg">
          You need at least one course and one learner group. Create those first, then come back here.
        </p>
      ) : (
        <CreateOfferingForm
          courses={courses.map((course) => ({ id: course.id, label: `${course.title} (${course.code})` }))}
          sections={groups.map((group) => ({
            id: group.id,
            label: actor.role === "ADMIN" ? `${group.name} · ${group.centreName}` : group.name,
          }))}
          courseId={query.courseId}
          sectionId={query.sectionId}
        />
      )}
    </Shell>
  );
}
