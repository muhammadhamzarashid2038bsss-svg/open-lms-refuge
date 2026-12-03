import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CreateGroupForm } from "@/components/manage-forms";
import { Shell } from "@/components/ui";
import { EmptyState } from "@/src/components/ui/empty-state";
import { getActor } from "@/lib/auth/actor";
import { homeForRole } from "@/lib/auth/permissions";
import { listLearnerGroups, listManagedCentres } from "@/lib/data/learner-groups";

export const instant = false;

export default function SectionsPage() {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading groups…</p>}>
      <SectionsHome />
    </Suspense>
  );
}

async function SectionsHome() {
  const actor = await getActor();
  if (!actor) redirect("/");
  if (actor.role !== "CENTER_DIRECTOR" && actor.role !== "ADMIN") redirect(homeForRole(actor.role));
  const groups = (await listLearnerGroups(actor)) ?? [];
  const centres = await listManagedCentres(actor);
  return (
    <Shell title="Learner groups" lede="A group is a set of learners. Subjects are linked afterwards, one offering at a time.">
      {groups.length === 0 ? (
        <EmptyState title="No learner groups">
          Create a group here. It will not create a course. When the group exists, link a subject from Offerings.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {groups.map((group) => (
            <li key={group.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-ink/15 p-4">
              <Link className="break-words text-lg font-semibold underline" href={`/sections/${group.id}`}>
                {group.name}
              </Link>
              <span>
                {group.centreName} · {group.learnerCount} learner{group.learnerCount === 1 ? "" : "s"}
              </span>
              {group.offerings.length === 0 ? (
                <span>No subject is linked yet.</span>
              ) : (
                <span className="break-words">{group.offerings.map((offering) => offering.label).join(", ")}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      <CreateGroupForm centres={centres} />
    </Shell>
  );
}
