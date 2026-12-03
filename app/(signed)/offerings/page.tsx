import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Shell } from "@/components/ui";
import { EmptyState } from "@/src/components/ui/empty-state";
import { getActor } from "@/lib/auth/actor";
import { homeForRole } from "@/lib/auth/permissions";
import { listOfferings, offeringStatusLabel } from "@/lib/data/offerings";

export const instant = false;

export default function OfferingsPage({
  searchParams,
}: {
  searchParams: Promise<{ courseId?: string; sectionId?: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading offerings…</p>}>
      <OfferingsHome searchParams={searchParams} />
    </Suspense>
  );
}

async function OfferingsHome({
  searchParams,
}: {
  searchParams: Promise<{ courseId?: string; sectionId?: string }>;
}) {
  const actor = await getActor();
  if (!actor) redirect("/");
  if (actor.role !== "CENTER_DIRECTOR" && actor.role !== "ADMIN") redirect(homeForRole(actor.role));
  const query = await searchParams;
  const offerings = (await listOfferings(actor, query)) ?? [];
  return (
    <Shell title="Offerings" lede="An offering is one subject taught to one learner group. Teachers are assigned here, not to the whole group.">
      <p className="text-lg">
        <Link className="underline" href="/offerings/new">
          Link a subject to a group
        </Link>
      </p>
      {offerings.length === 0 ? (
        <EmptyState title="No offerings">
          Link an existing course to an existing learner group. This does not create a course or a group.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {offerings.map((offering) => (
            <li key={offering.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-ink/15 p-4">
              <Link className="break-words text-lg font-semibold underline" href={`/offerings/${offering.id}`}>
                {offering.label}
              </Link>
              <span>
                {offeringStatusLabel(offering.active)} · {offering.centreName}
              </span>
              <span className="break-words">
                {offering.teacherNames.length > 0 ? offering.teacherNames.join(", ") : "No teacher assigned"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}
