import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { secondaryButtonClass, Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { readLearnerSection } from "@/lib/data/courses";

export const instant = false;

const NO_SUBJECTS = "No subjects are currently available for this group.";

export default function StudentSectionPage({ params }: { params: Promise<{ sectionId: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading section…</p>}>
      <StudentSection params={params} />
    </Suspense>
  );
}

async function StudentSection({ params }: { params: Promise<{ sectionId: string }> }) {
  const { sectionId } = await params;
  const actor = await getActor();
  const guard = pageGuard(actor, "STUDENT");
  if (!guard.ok) redirect(guard.redirectTo);
  const section = actor ? await readLearnerSection(actor, sectionId) : null;
  if (!section) redirect("/student");

  return (
    <Shell title={section.name} lede="Choose a subject in this group.">
      {section.activeOfferings.length === 0 ? <p className="text-lg">{NO_SUBJECTS}</p> : null}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {section.activeOfferings.map((offering) => (
          <li key={offering.id} className="flex flex-col gap-2 rounded-lg border-2 border-zinc-950 p-3">
            <h2 className="text-xl font-semibold">{offering.courseTitle}</h2>
            <p className="text-lg">{offering.courseTitle} — {section.name}</p>
            {offering.teacherNames && offering.teacherNames.length > 0 ? (
              <p className="text-lg">Teacher: {offering.teacherNames.join(", ")}</p>
            ) : null}
            {offering.nextClassLabel ? <p className="text-lg">Next class: {offering.nextClassLabel}</p> : null}
            <Link className={secondaryButtonClass} href={`/student/offerings/${offering.id}`}>
              Open {offering.courseTitle}
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-lg">
        <Link className="underline" href="/student">
          Back to learner home
        </Link>
      </p>
    </Shell>
  );
}
