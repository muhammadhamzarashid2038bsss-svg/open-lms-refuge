import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ResourceList } from "@/components/resource-list";
import { Shell } from "@/components/ui";
import { SectionTabs } from "@/src/components/ui/section-tabs";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { readLearnerSection } from "@/lib/data/courses";
import { semesterLabel } from "@/lib/lms/resources";

export const instant = false;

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
    <Shell
      title={section.name}
      lede={
        section.academicYear != null && section.semester
          ? `${section.courseTitle} · ${section.academicYear} · ${semesterLabel(section.semester)}`
          : section.courseTitle
      }
    >
      <SectionTabs
        label="Section"
        tabs={[
          {
            id: "materials",
            label: "Materials",
            panel: (
              <div className="flex flex-col gap-3">
                {section.activeOfferings.length === 0 ? (
                  <p className="text-lg">No subjects have been linked to this group yet.</p>
                ) : null}
                {section.activeOfferings.length > 1 ? (
                  <ul className="flex flex-col gap-2 text-lg">
                    {section.activeOfferings.map((offering) => (
                      <li key={offering.id}>{offering.courseTitle}</li>
                    ))}
                  </ul>
                ) : null}
                <ResourceList resources={section.resources} downloadableCount={section.downloadableCount} />
              </div>
            ),
          },
          {
            id: "links",
            label: "This section",
            panel: (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <li>
                  <Link className="inline-flex min-h-12 items-center underline" href="/student">
                    Back to learner home
                  </Link>
                </li>
                <li>
                  <Link className="inline-flex min-h-12 items-center underline" href={`/sections/${section.id}/timetable`}>
                    Weekly timetable
                  </Link>
                </li>
                <li>
                  <Link className="inline-flex min-h-12 items-center underline" href="/student/homework">
                    Homework files
                  </Link>
                </li>
              </ul>
            ),
          },
        ]}
      />
    </Shell>
  );
}
