import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CourseList } from "@/components/course-list";
import { CreateCourseForm } from "@/components/course-forms";
import { Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { canManageCourse, homeForRole } from "@/lib/auth/permissions";
import { listCourses } from "@/lib/data/courses";
import { listManagedCentres } from "@/lib/data/learner-groups";

export const instant = false;

export default function CoursesPage() {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading courses…</p>}>
      <CoursesHome />
    </Suspense>
  );
}

async function CoursesHome() {
  const actor = await getActor();
  if (!actor) redirect("/");
  if (actor.role !== "TEACHER" && actor.role !== "CENTER_DIRECTOR" && actor.role !== "ADMIN") {
    redirect(homeForRole(actor.role));
  }
  const courses = (await listCourses(actor)) ?? [];
  const canCreate = canManageCourse(actor, actor.centerId) || actor.role === "ADMIN";
  const centres = canCreate ? await listManagedCentres(actor) : [];
  const year = new Date().getFullYear();
  return (
    <Shell title="Courses" lede="Subjects in the catalogue. A course is not a learner group and does not set a timetable.">
      <CourseList courses={courses} />
      {canCreate ? <CreateCourseForm defaultYear={year} centres={centres} /> : null}
    </Shell>
  );
}
