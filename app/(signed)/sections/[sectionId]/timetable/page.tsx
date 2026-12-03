import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { TimetableWeek } from "@/components/timetable-week";
import { Shell } from "@/components/ui";
import { Alert } from "@/src/components/ui/alert";
import { getActor } from "@/lib/auth/actor";
import { homeForRole } from "@/lib/auth/permissions";
import { readWeeklyTimetable } from "@/lib/data/timetable";

export const instant = false;

export default function TimetablePage({
  params,
  searchParams,
}: {
  params: Promise<{ sectionId: string }>;
  searchParams: Promise<{ week?: string | string[]; offeringId?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading the timetable…</p>}>
      <Timetable params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Timetable({
  params,
  searchParams,
}: {
  params: Promise<{ sectionId: string }>;
  searchParams: Promise<{ week?: string | string[]; offeringId?: string | string[] }>;
}) {
  const { sectionId } = await params;
  const query = await searchParams;
  const weekValue = Array.isArray(query.week) ? query.week[0] : query.week;
  const offeringValue = Array.isArray(query.offeringId) ? query.offeringId[0] : query.offeringId;
  const actor = await getActor();
  if (!actor) redirect("/");
  const result = await readWeeklyTimetable(actor, sectionId, weekValue ?? null, new Date(), undefined, offeringValue ?? null);
  if (result.kind === "choose-offering") {
    redirect(actor.role === "TEACHER" ? "/teacher/sections" : homeForRole(actor.role));
  }
  if (result.kind === "hidden") redirect(homeForRole(actor.role));
  if (actor.role === "TEACHER" && !offeringValue && result.kind === "ok" && result.timetable.offeringId) {
    const params = new URLSearchParams();
    if (result.timetable.weekOf) params.set("week", result.timetable.weekOf);
    params.set("offeringId", result.timetable.offeringId);
    redirect(`/sections/${sectionId}/timetable?${params.toString()}`);
  }
  if (result.kind === "invalid-timezone") {
    return (
      <Shell title="Weekly timetable">
        <Alert variant="error" title="Not opened">The center clock setting needs a fix before the timetable can be shown.</Alert>
      </Shell>
    );
  }
  const timetable = result.timetable;
  return (
    <Shell
      wide
      title={timetable.offeringId ? `${timetable.courseTitle} — ${timetable.sectionName}` : `${timetable.sectionName} timetable`}
      lede={timetable.offeringId ? `${timetable.courseTitle} — ${timetable.sectionName}. Times follow the learning center clock.` : `${timetable.courseTitle}. Times follow the learning center clock.`}
    >
      <p className="text-lg">
        <Link className="underline" href={homeForRole(actor.role)}>
          Back
        </Link>
        {timetable.canManage ? (
          <>
            {" · "}
            <Link className="underline" href={`/courses/${timetable.courseId}`}>
              Course materials
            </Link>
          </>
        ) : null}
      </p>
      <TimetableWeek timetable={timetable} />
    </Shell>
  );
}
