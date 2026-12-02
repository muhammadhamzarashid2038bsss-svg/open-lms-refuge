import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Shell } from "@/components/ui";
import { EmptyState } from "@/src/components/ui/empty-state";
import { getActor } from "@/lib/auth/actor";
import { homeForRole } from "@/lib/auth/permissions";
import { reviewTimetable } from "@/lib/data/timetable-review";

export const instant = false;

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

export default function TimetableReviewPage({ searchParams }: { searchParams: Promise<{ courseId?: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading timetable…</p>}>
      <TimetableReview searchParams={searchParams} />
    </Suspense>
  );
}

async function TimetableReview({ searchParams }: { searchParams: Promise<{ courseId?: string }> }) {
  const actor = await getActor();
  if (!actor) redirect("/");
  if (actor.role !== "CENTER_DIRECTOR" && actor.role !== "ADMIN") redirect(homeForRole(actor.role));
  const query = await searchParams;
  const rows = (await reviewTimetable(actor, { courseId: query.courseId })) ?? [];
  return (
    <Shell
      title="Timetable"
      lede="Meetings already on the timetable, for the last two weeks and the next four. This page does not create or move a class."
    >
      {query.courseId ? (
        <p className="text-lg">
          <Link className="underline" href="/manage/timetable">
            Show every subject
          </Link>
        </p>
      ) : null}
      {rows.length === 0 ? (
        <EmptyState title="No meetings in this window">
          Meetings appear here after they are on a subject&apos;s timetable. This page does not add them.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.id} className="flex min-w-0 flex-col gap-1 rounded-xl border border-ink/15 p-4">
              <span className="break-words text-lg font-semibold">{row.label}</span>
              <span>
                {when(row.startsAt)} – {when(row.endsAt)} · {row.status}
              </span>
              <span className="break-words">{row.teachers}</span>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}
