import Link from "next/link";
import type { ReactNode } from "react";
import { secondaryButtonClass } from "@/components/ui";
import { Card, cardSurface } from "@/src/components/ui/card";
import { cx } from "@/src/components/ui/tones";

// The page heading is the centre name, so this card does not repeat it.
// It labels the three figures already loaded for this centre. Check-ins,
// performance, notes, and reports stay in the menu.

export type DirectorSummaryView = {
  name: string;
  learnerCount: number;
  sectionCount: number;
  code: string;
};

export type DirectorTimetableCard = {
  id: string;
  name: string;
  courseTitle: string;
};

export function DirectorDashboard({
  summary,
  notice,
  sections,
  people,
  phone,
}: {
  summary: DirectorSummaryView | null;
  notice: ReactNode;
  sections: DirectorTimetableCard[];
  people: ReactNode;
  phone: ReactNode;
}) {
  return (
    <>
      {summary ? (
        <Card aria-labelledby="center-summary-heading">
          <h2 id="center-summary-heading" className="sr-only">
            Centre summary
          </h2>
          <dl className="grid grid-cols-2 gap-4 text-lg">
            <div>
              <dt className="font-medium">Learners</dt>
              <dd>{summary.learnerCount}</dd>
            </div>
            <div>
              <dt className="font-medium">Sections</dt>
              <dd>{summary.sectionCount}</dd>
            </div>
            <div className="col-span-2">
              <dt className="font-medium">Centre code</dt>
              <dd>{summary.code}</dd>
            </div>
          </dl>
        </Card>
      ) : null}
      {notice}
      <section id="timetables" data-nav-target="" aria-labelledby="timetables-heading" className="flex flex-col gap-3">
        <h2 id="timetables-heading" className="text-xl font-semibold">
          Weekly timetables
        </h2>
        <p className="text-lg leading-7">Choose Take attendance on a class to mark who came.</p>
        {sections.length === 0 ? <p className="text-lg">No sections yet.</p> : null}
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {sections.map((section) => (
            <li key={section.id} className={cx("flex h-full min-w-0 flex-col gap-2", cardSurface)}>
              <h3 className="min-w-0 break-words text-xl font-semibold">{section.name}</h3>
              <p className="min-w-0 break-words text-lg">{section.courseTitle}</p>
              <Link className={cx(secondaryButtonClass, "mt-auto")} href={`/sections/${section.id}/timetable`}>
                Open timetable
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section id="people" data-nav-target="" aria-labelledby="people-heading" className="flex flex-col gap-6">
        <h2 id="people-heading" className="text-xl font-semibold">
          People
        </h2>
        {people}
      </section>
      {phone}
    </>
  );
}
