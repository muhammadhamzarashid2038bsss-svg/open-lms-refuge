import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AddResourceForm, EditCourseForm } from "@/components/course-forms";
import { ResourceList } from "@/components/resource-list";
import { Shell } from "@/components/ui";
import { SectionTabs } from "@/src/components/ui/section-tabs";
import { EmptyState } from "@/src/components/ui/empty-state";
import { getActor } from "@/lib/auth/actor";
import { canManageCourse, canManageResource, homeForRole, sectionsForMaterialUpload } from "@/lib/auth/permissions";
import { readCourse } from "@/lib/data/courses";
import { offeringStatusLabel } from "@/lib/data/offerings";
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
  if (actor.role !== "TEACHER" && actor.role !== "CENTER_DIRECTOR" && actor.role !== "ADMIN") {
    redirect(homeForRole(actor.role));
  }
  const course = await readCourse(actor, courseId);
  if (!course) redirect("/courses");
  const manage = canManageCourse(actor, course.centerId);
  const visibleOfferings = actor.role === "TEACHER"
    ? course.offerings.filter((offering) => offering.active && actor.assignedOfferingIds.includes(offering.id))
    : course.offerings;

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
        {manage ? (
          <>
            {" · "}
            <Link className="underline" href={`/manage/timetable?courseId=${course.id}`}>
              Timetable for this subject
            </Link>
          </>
        ) : null}
      </p>
      <SectionTabs
        label="Course"
        tabs={[
          {
            id: "offerings",
            label: "Where it is taught",
            panel: (
              <section className="flex flex-col gap-3">
                <h2 className="text-xl font-semibold">Groups learning this subject</h2>
                {visibleOfferings.length === 0 ? (
                  <EmptyState title="Not taught to a group yet">
                    This subject is in the catalogue only. Create an offering by linking it to a learner group that already exists.
                  </EmptyState>
                ) : (
                  <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {visibleOfferings.map((offering) => (
                      <li key={offering.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-ink/15 bg-sky-fill p-4 text-sky-ink">
                        <span className="break-words text-lg font-semibold">{offering.label}</span>
                        <span>{offeringStatusLabel(offering.active)}</span>
                        {actor.role === "TEACHER" ? (
                          <Link className="inline-flex min-h-12 items-center underline" href={`/teacher/offerings/${offering.id}`}>
                            Open this subject
                          </Link>
                        ) : manage ? (
                          <Link className="inline-flex min-h-12 items-center underline" href={`/offerings/${offering.id}`}>
                            Open offering
                          </Link>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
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
                manage={manage || actor.role === "TEACHER"}
                courseId={course.id}
              />
            ),
          },
          ...(manage
            ? [
                {
                  id: "edit",
                  label: "Edit course",
                  panel: <EditCourseForm course={course} />,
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
                        centerId: course.centerId,
                        sectionId: null,
                        courseSectionIds: course.sections.map((section) => section.id),
                        courseOfferingIds: course.offerings.map((offering) => offering.id),
                      })}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
    </Shell>
  );
}
