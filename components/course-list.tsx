import Link from "next/link";
import { EmptyState } from "@/src/components/ui/empty-state";
import { semesterLabel } from "@/lib/lms/resources";
import { secondaryButtonClass } from "./ui";

export type CourseLinkItem = {
  id: string;
  title: string;
  code: string;
  academicYear: number;
  semester: string;
  sectionCount: number;
};

/// Each course is one full-width control. A small text link is hard to tap
/// on a shared phone. The destination and the words stay the ones already loaded.
export function CourseList({ courses }: { courses: CourseLinkItem[] }) {
  if (courses.length === 0) {
    return (
      <EmptyState title="No courses">
        No course is visible to you yet. Create one below.
      </EmptyState>
    );
  }
  return (
    <>
      <table className="hidden w-full table-fixed border-collapse text-left text-lg md:table">
        <thead>
          <tr className="border-b border-ink/20">
            <th className="px-2 py-3">Course</th>
            <th className="px-2 py-3">Code</th>
            <th className="px-2 py-3">Year</th>
            <th className="px-2 py-3">Term</th>
            <th className="px-2 py-3">Sections</th>
          </tr>
        </thead>
        <tbody>
          {courses.map((course) => (
            <tr key={course.id} className="border-b border-ink/10">
              <td className="min-w-0 break-words px-2 py-3">
                <Link className="font-medium text-sky-700 underline" href={`/courses/${course.id}`}>
                  {course.title}
                </Link>
              </td>
              <td className="break-all px-2 py-3">{course.code}</td>
              <td className="px-2 py-3">{course.academicYear}</td>
              <td className="break-words px-2 py-3">{semesterLabel(course.semester)}</td>
              <td className="px-2 py-3">{course.sectionCount}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="flex flex-col gap-3 text-lg md:hidden">
        {courses.map((course) => (
          <li key={course.id}>
            <Link className={secondaryButtonClass} href={`/courses/${course.id}`}>
              {course.title} · {course.code} · {course.academicYear} · {semesterLabel(course.semester)} ·{" "}
              {course.sectionCount} section{course.sectionCount === 1 ? "" : "s"}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
