import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AssignTeacherForm, EndTeacherForm, OfferingStatusForm } from "@/components/manage-forms";
import { Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { homeForRole } from "@/lib/auth/permissions";
import { defaultStartDay, offeringStatusLabel, readOffering } from "@/lib/data/offerings";

export const instant = false;

export default function OfferingDetailPage({ params }: { params: Promise<{ offeringId: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading offering…</p>}>
      <OfferingDetail params={params} />
    </Suspense>
  );
}

async function OfferingDetail({ params }: { params: Promise<{ offeringId: string }> }) {
  const { offeringId } = await params;
  const actor = await getActor();
  if (!actor) redirect("/");
  if (actor.role !== "CENTER_DIRECTOR" && actor.role !== "ADMIN") redirect(homeForRole(actor.role));
  const offering = await readOffering(actor, offeringId);
  if (!offering) redirect("/offerings");
  const today = defaultStartDay();
  const current = offering.teachers.filter((teacher) => teacher.open);
  const history = offering.teachers.filter((teacher) => !teacher.open);
  return (
    <Shell title={offering.label} lede={`${offering.centreName} · ${offeringStatusLabel(offering.active)}`}>
      <p className="text-lg">
        <Link className="underline" href="/offerings">
          All offerings
        </Link>
        {" · "}
        <Link className="underline" href={`/sections/${offering.sectionId}`}>
          Learner group
        </Link>
        {" · "}
        <Link className="underline" href={`/courses/${offering.courseId}`}>
          Course
        </Link>
      </p>
      <p className="max-w-3xl text-lg leading-7">
        {offering.active
          ? "Retiring keeps meetings, marks, notes, and files. It only stops new teaching work."
          : "This subject is retired. Past records stay. New teacher assignments are closed."}
      </p>
      <OfferingStatusForm offeringId={offering.id} active={offering.active} />
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Current teachers</h2>
        {current.length === 0 ? <p className="text-lg">No teacher is assigned right now.</p> : null}
        <ul className="flex flex-col gap-3">
          {current.map((teacher) => (
            <li key={teacher.id} className="flex flex-col gap-2 rounded-xl border border-ink/15 p-4">
              <span className="text-lg font-semibold">{teacher.teacherName}</span>
              <span>From {teacher.startsOn}</span>
              {teacher.accessClosed ? <span>Access closed</span> : null}
              {offering.active ? (
                <EndTeacherForm offeringId={offering.id} assignmentId={teacher.id} defaultDay={today} />
              ) : null}
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Earlier teachers</h2>
        {history.length === 0 ? <p className="text-lg">No earlier assignment is on record.</p> : null}
        <ul className="flex flex-col gap-2">
          {history.map((teacher) => (
            <li key={teacher.id} className="rounded-xl border border-ink/15 p-4">
              <span className="text-lg">{teacher.teacherName}</span>
              <span>
                {" "}
                · {teacher.startsOn} to {teacher.endsOn}
              </span>
              {teacher.accessClosed ? <span> · Access closed</span> : null}
            </li>
          ))}
        </ul>
      </section>
      {offering.active ? (
        <AssignTeacherForm offeringId={offering.id} teachers={offering.centreTeachers} defaultDay={today} />
      ) : (
        <p className="text-lg">Activate the offering before assigning another teacher.</p>
      )}
    </Shell>
  );
}
