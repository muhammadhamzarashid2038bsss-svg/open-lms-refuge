import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { homeForRole } from "@/lib/auth/permissions";
import { listHandoffReports } from "@/lib/data/handoff";

export const instant = false;

export default function HandoffListPage() {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading handoff reports…</p>}>
      <HandoffList />
    </Suspense>
  );
}

async function HandoffList() {
  const actor = await getActor();
  if (!actor) redirect("/");
  const reports = await listHandoffReports(actor);
  if (!reports) redirect(homeForRole(actor.role));
  return (
    <Shell title="Handoff reports" lede="A report is prepared when a teacher is switched off or a section assignment ends.">
      <p className="text-lg">
        <Link className="underline" href={homeForRole(actor.role)}>
          Back
        </Link>
      </p>
      {reports.length === 0 ? <p className="text-lg">No handoff report is available.</p> : null}
      <table className="hidden w-full table-fixed border-collapse text-left text-lg md:table">
        <thead>
          <tr className="border-b border-ink/20">
            <th className="px-2 py-3">Class</th>
            <th className="px-2 py-3">Reason</th>
            <th className="px-2 py-3">Recipient</th>
            <th className="px-2 py-3">Open</th>
          </tr>
        </thead>
        <tbody>
          {reports.map((report) => (
            <tr key={report.id} className="border-b border-ink/10">
              <td className="min-w-0 break-words px-2 py-3">
                {report.courseTitle} · {report.sectionName}
              </td>
              <td className="break-words px-2 py-3">
                {report.reasonLabel} · {report.generatedAtLabel}
              </td>
              <td className="break-words px-2 py-3">{report.recipientName}</td>
              <td className="px-2 py-3">
                <Link className="underline" href={`/handoff/${report.id}`}>
                  Open report
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="flex flex-col gap-3 md:hidden">
        {reports.map((report) => (
          <li key={report.id} className="min-w-0 rounded-xl border border-ink/15 p-3">
            <p className="break-words text-lg font-medium">
              {report.courseTitle} · {report.sectionName}
            </p>
            <p className="break-words text-base">
              {report.reasonLabel} · {report.generatedAtLabel}
            </p>
            <p className="break-words text-base">Recipient: {report.recipientName}</p>
            <p className="text-lg">
              <Link className="underline" href={`/handoff/${report.id}`}>
                Open report
              </Link>
            </p>
          </li>
        ))}
      </ul>
    </Shell>
  );
}
