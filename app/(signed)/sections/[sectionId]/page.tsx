import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { EnrolLearnerForm, RenameGroupForm, WithdrawLearnerForm } from "@/components/manage-forms";
import { Shell } from "@/components/ui";
import { EmptyState } from "@/src/components/ui/empty-state";
import { getActor } from "@/lib/auth/actor";
import { homeForRole } from "@/lib/auth/permissions";
import { readLearnerGroup } from "@/lib/data/learner-groups";
import { offeringStatusLabel } from "@/lib/data/offerings";

export const instant = false;

export default function SectionDetailPage({ params }: { params: Promise<{ sectionId: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading group…</p>}>
      <SectionDetail params={params} />
    </Suspense>
  );
}

async function SectionDetail({ params }: { params: Promise<{ sectionId: string }> }) {
  const { sectionId } = await params;
  const actor = await getActor();
  if (!actor) redirect("/");
  if (actor.role !== "CENTER_DIRECTOR" && actor.role !== "ADMIN") redirect(homeForRole(actor.role));
  const group = await readLearnerGroup(actor, sectionId);
  if (!group) redirect("/sections");
  const activeLearners = group.learners.filter((learner) => learner.status === "ACTIVE");
  return (
    <Shell title={group.name} lede={`${group.centreName}. Learners belong to this group. Subjects are separate offerings.`}>
      <p className="text-lg">
        <Link className="underline" href="/sections">
          All groups
        </Link>
      </p>
      <RenameGroupForm sectionId={group.id} name={group.name} />
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Subjects taught to this group</h2>
        {group.offerings.length === 0 ? (
          <EmptyState title="No subject linked">
            An offering must be created by linking an existing course to this group. This page does not create a course.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-2">
            {group.offerings.map((offering) => (
              <li key={offering.id}>
                <Link className="text-lg underline" href={`/offerings/${offering.id}`}>
                  {offering.label}
                </Link>
                <span> · {offeringStatusLabel(offering.active)}</span>
              </li>
            ))}
          </ul>
        )}
        <Link className="inline-flex min-h-12 items-center underline" href={`/offerings/new?sectionId=${group.id}`}>
          Link a subject
        </Link>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Learners</h2>
        {activeLearners.length === 0 ? <p className="text-lg">No learner is enrolled right now.</p> : null}
        <ul className="flex flex-col gap-3">
          {group.learners.map((learner) => (
            <li key={learner.enrollmentId} className="flex flex-col gap-2 rounded-xl border border-ink/15 p-4 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-lg">
                {learner.displayName} · {learner.learnerCode} · {learner.status === "ACTIVE" ? "Enrolled" : learner.status === "WITHDRAWN" ? "Withdrawn" : "Completed"}
              </span>
              {learner.status === "ACTIVE" ? (
                <WithdrawLearnerForm sectionId={group.id} learnerId={learner.learnerId} />
              ) : null}
            </li>
          ))}
        </ul>
        <EnrolLearnerForm sectionId={group.id} learners={group.centreLearners} />
      </section>
    </Shell>
  );
}
