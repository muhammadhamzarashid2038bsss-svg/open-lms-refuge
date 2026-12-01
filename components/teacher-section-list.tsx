import Link from "next/link";
import { secondaryButtonClass } from "./ui";

// A teacher on a shared phone needs a page that starts the job they named.
// Attendance and the gradebook used to scroll the home page, so the tap
// looked frozen. These cards only link to the timetable and gradebook that
// already exist.

export type TeacherSectionCard = {
  id: string;
  name: string;
  course: { title: string };
};

export const NO_ASSIGNED_SECTIONS = "You don't have any sections assigned yet. Contact your centre director.";

export function TeacherSectionList({
  sections,
  mode,
}: {
  sections: TeacherSectionCard[];
  mode: "sections" | "attendance" | "gradebook";
}) {
  if (sections.length === 0) {
    return <p className="text-lg">{NO_ASSIGNED_SECTIONS}</p>;
  }
  return (
    <table className="w-full min-w-0 border-collapse text-left">
      <thead className="hidden md:table-header-group">
        <tr>
          <th className="px-3 py-2 text-lg">Section</th>
          <th className="px-3 py-2 text-lg">Course</th>
          <th className="px-3 py-2 text-lg">Open</th>
        </tr>
      </thead>
      <tbody>
        {sections.map((section) => (
          <tr key={section.id} className="flex flex-col gap-2 border-b border-ink/15 py-3 md:table-row">
            <td className="block min-w-0 px-1 md:table-cell md:px-3 md:py-3">
              <h2 className="break-words text-xl font-semibold">{section.name}</h2>
            </td>
            <td className="block min-w-0 break-words px-1 text-lg md:table-cell md:px-3 md:py-3">{section.course.title}</td>
            <td className="block min-w-0 px-1 md:table-cell md:px-3 md:py-3">
              {mode === "attendance" ? (
                <Link className={secondaryButtonClass} href={`/sections/${section.id}/timetable`}>
                  Open timetable
                </Link>
              ) : null}
              {mode === "gradebook" ? (
                <Link className={secondaryButtonClass} href={`/teacher/sections/${section.id}/gradebook`}>
                  Open gradebook
                </Link>
              ) : null}
              {mode === "sections" ? (
                <div className="flex flex-col gap-2">
                  <Link className={secondaryButtonClass} href={`/sections/${section.id}/timetable`}>
                    Timetable
                  </Link>
                  <Link className={secondaryButtonClass} href={`/teacher/sections/${section.id}/gradebook`}>
                    Gradebook
                  </Link>
                  <Link className={secondaryButtonClass} href={`/teacher/sections/${section.id}/performance`}>
                    Performance
                  </Link>
                </div>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
