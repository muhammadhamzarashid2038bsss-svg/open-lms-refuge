import Link from "next/link";
import { buttonClass, secondaryButtonClass } from "./ui";

export const NO_ASSIGNED_SUBJECTS = "You don't have any subjects assigned yet. Contact your centre director.";

export type TeacherOfferingCard = {
  id: string;
  sectionId: string;
  label: string;
  courseTitle: string;
  sectionName: string;
};

function timetableHref(offering: TeacherOfferingCard): string {
  return `/sections/${offering.sectionId}/timetable?offeringId=${offering.id}`;
}

export function TeacherSectionList({
  offerings,
  mode,
}: {
  offerings: TeacherOfferingCard[];
  mode: "sections" | "attendance" | "gradebook";
}) {
  if (offerings.length === 0) {
    return <p className="text-lg">{NO_ASSIGNED_SUBJECTS}</p>;
  }

  return (
    <ul className="flex flex-col gap-4">
      {offerings.map((offering) => (
        <li key={offering.id} className="rounded-2xl border border-ink/15 bg-card p-4">
          <p className="text-xl font-semibold">{offering.label}</p>
          <p className="text-lg text-ink-soft">{offering.courseTitle}</p>
          <p className="text-lg text-ink-soft">{offering.sectionName}</p>
          {mode === "sections" ? (
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Link className={buttonClass} href={`/teacher/offerings/${offering.id}`}>
                Open subject
              </Link>
              <Link className={secondaryButtonClass} href={timetableHref(offering)}>
                Timetable
              </Link>
              <Link className={secondaryButtonClass} href={`/teacher/offerings/${offering.id}/gradebook`}>
                Gradebook
              </Link>
              <Link className={secondaryButtonClass} href={`/teacher/offerings/${offering.id}/performance`}>
                Performance
              </Link>
            </div>
          ) : null}
          {mode === "attendance" ? (
            <div className="mt-3">
              <Link className={buttonClass} href={timetableHref(offering)}>
                Take attendance
              </Link>
            </div>
          ) : null}
          {mode === "gradebook" ? (
            <div className="mt-3">
              <Link className={buttonClass} href={`/teacher/offerings/${offering.id}/gradebook`}>
                Open gradebook
              </Link>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
