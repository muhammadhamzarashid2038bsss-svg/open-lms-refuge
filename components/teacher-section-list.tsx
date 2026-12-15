"use client";

import Link from "next/link";
import { useT } from "@/components/i18n/locale-provider";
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
  const t = useT();
  if (offerings.length === 0) {
    return <p className="text-lg">{t("list.noSubjects")}</p>;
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
                {t("list.openSubject")}
              </Link>
              <Link className={secondaryButtonClass} href={timetableHref(offering)}>
                {t("list.timetable")}
              </Link>
              <Link className={secondaryButtonClass} href={`/teacher/offerings/${offering.id}/gradebook`}>
                {t("list.gradebook")}
              </Link>
              <Link className={secondaryButtonClass} href={`/teacher/offerings/${offering.id}/performance`}>
                {t("list.performance")}
              </Link>
            </div>
          ) : null}
          {mode === "attendance" ? (
            <div className="mt-3">
              <Link className={buttonClass} href={timetableHref(offering)}>
                {t("list.takeAttendance")}
              </Link>
            </div>
          ) : null}
          {mode === "gradebook" ? (
            <div className="mt-3">
              <Link className={buttonClass} href={`/teacher/offerings/${offering.id}/gradebook`}>
                {t("list.openGradebook")}
              </Link>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
