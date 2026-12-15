import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoadingLine } from "@/components/i18n/loading-line";
import { CourseList } from "@/components/course-list";
import { CreateCourseForm } from "@/components/course-forms";
import { Shell } from "@/components/ui";
import { getTranslator } from "@/lib/i18n/server";
import { getActor } from "@/lib/auth/actor";
import { canManageCourse, homeForRole } from "@/lib/auth/permissions";
import { listCourses } from "@/lib/data/courses";
import { listManagedCentres } from "@/lib/data/learner-groups";

export const instant = false;

export default async function CoursesPage() {
  return (
    <Suspense fallback={<LoadingLine label="page.courses.loading" />}>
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
  const { t } = await getTranslator();
  const year = new Date().getFullYear();
  return (
    <Shell title={t("page.courses.title")} lede={t("page.courses.lede")}>
      <CourseList courses={courses} />
      {canCreate ? <CreateCourseForm defaultYear={year} centres={centres} /> : null}
    </Shell>
  );
}
