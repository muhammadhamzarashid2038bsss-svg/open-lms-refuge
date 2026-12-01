import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AddResourceForm, AddSectionForm } from "@/components/course-forms";
import { ResourceList } from "@/components/resource-list";
import { Shell } from "@/components/ui";
import { SectionTabs } from "@/src/components/ui/section-tabs";
import { getActor } from "@/lib/auth/actor";
import { canManageResource, homeForRole, sectionsForMaterialUpload } from "@/lib/auth/permissions";
import { readCourse } from "@/lib/data/courses";
import { semesterLabel } from "@/lib/lms/resources";

export const instant = false;

export default function CourseDetailPage({ params }: { params: Promise<{ courseId: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading course…</p>}>
      <CourseDetail params={params} />
    </Suspense>
  );
}

async function CourseDetail({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const actor = await getActor();
  if (!actor) redirect("/");
  if (actor.role !== "TEACHER" && actor.role !== "CENTER_DIRECTOR") {
    redirect(homeForRole(actor.role));
  }
  const course = await readCourse(actor, courseId);
  if (!course) redirect("/courses");

  return (
    <Shell
      title={course.title}
      lede={`${course.code} · ${course.academicYear} · ${semesterLabel(course.semester)}`}
    >
      {course.summary ? <p className="min-w-0 max-w-3xl break-words text-lg leading-7">{course.summary}</p> : null}
      <p className="text-lg">
        <Link className="underline" href="/courses">
          All courses
        </Link>
      </p>
      <SectionTabs
        label="Course"
        tabs={[
          {
            id: "sections",
            label: "Sections",
            panel: (
              <section className="flex flex-col gap-2">
                <h2 className="text-xl font-semibold">Sections</h2>
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {course.sections.map((section) => (
                    <li key={section.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-ink/15 bg-sky-fill p-4 text-sky-ink">
                      <span className="break-words text-lg font-semibold">{section.name}</span>
                      <Link className="inline-flex min-h-12 items-center underline" href={`/sections/${section.id}/timetable`}>
                        Weekly timetable
                      </Link>
                    </li>
                  ))}
                  {course.sections.length === 0 ? <li>No sections yet.</li> : null}
                </ul>
              </section>
            ),
          },
          {
            id: "materials",
            label: "Materials",
            panel: (
              <ResourceList
                resources={course.resources}
                downloadableCount={course.downloadableCount}
                manage
                courseId={course.id}
              />
            ),
          },
          {
            id: "add-section",
            label: "Add a section",
            panel: <AddSectionForm courseId={course.id} />,
          },
          {
            id: "add-material",
            label: "Add material",
            panel: (
              <AddResourceForm
                courseId={course.id}
                sections={sectionsForMaterialUpload(actor, course.sections)}
                allowWholeCourse={canManageResource(actor, {
                  id: course.id,
                  centerId: actor.centerId,
                  sectionId: null,
                  courseSectionIds: course.sections.map((section) => section.id),
                })}
              />
            ),
          },
        ]}
      />
    </Shell>
  );
}
