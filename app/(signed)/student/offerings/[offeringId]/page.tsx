import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LearnerHomework } from "@/components/learner-homework";
import { ResourceList } from "@/components/resource-list";
import { secondaryButtonClass, Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { readLearnerOffering } from "@/lib/data/learner-offerings";

export const instant = false;

export default function StudentOfferingPage({ params }: { params: Promise<{ offeringId: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading this subject…</p>}>
      <StudentOffering params={params} />
    </Suspense>
  );
}

async function StudentOffering({ params }: { params: Promise<{ offeringId: string }> }) {
  const { offeringId } = await params;
  const actor = await getActor();
  const guard = pageGuard(actor, "STUDENT");
  if (!guard.ok) redirect(guard.redirectTo);
  const offering = actor ? await readLearnerOffering(actor, offeringId) : null;
  if (!offering || !actor?.learnerId) redirect("/student");

  return (
    <Shell title={offering.courseTitle} lede={offering.sectionName}>
      <p className="text-lg">
        <Link className="underline" href={`/student/sections/${offering.sectionId}`}>
          Back to {offering.sectionName}
        </Link>
      </p>
      <p className="text-lg">{offering.label}</p>
      {offering.teacherNames.length > 0 ? (
        <p className="text-lg">Teacher: {offering.teacherNames.join(", ")}</p>
      ) : null}
      <ResourceList resources={offering.resources} downloadableCount={offering.downloadableCount} />
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Classes</h2>
        {offering.classes.length === 0 ? <p className="text-lg">No classes are scheduled for this subject.</p> : null}
        <ul className="flex flex-col gap-3">
          {offering.classes.map((meeting) => (
            <li key={meeting.id} className="rounded-lg border-2 border-zinc-950 p-3">
              <p className="text-lg font-medium">{meeting.title}</p>
              <p className="text-lg">{meeting.whenLabel}</p>
              <p className="text-lg">{meeting.statusLabel}</p>
            </li>
          ))}
        </ul>
        <Link className={secondaryButtonClass} href={`/sections/${offering.sectionId}/timetable?offeringId=${offering.id}`}>
          Weekly timetable for this subject
        </Link>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Homework</h2>
        {offering.paperTasks.length === 0 && offering.homework.length === 0 ? (
          <p className="text-lg">No homework for this subject yet.</p>
        ) : null}
        <ul className="flex flex-col gap-3">
          {offering.paperTasks.map((task) => (
            <li key={task.id} className="rounded-lg border-2 border-zinc-950 p-3">
              <p className="text-lg font-medium">{task.title}</p>
              <p className="text-lg">{task.kindLabel}</p>
              {task.dueLabel ? <p className="text-lg">Due {task.dueLabel}</p> : null}
            </li>
          ))}
        </ul>
        {offering.homework.length > 0 ? (
          <LearnerHomework
            centerId={actor.centerId}
            userId={actor.id}
            learnerId={actor.learnerId}
            assignments={offering.homework}
          />
        ) : null}
      </section>
    </Shell>
  );
}
