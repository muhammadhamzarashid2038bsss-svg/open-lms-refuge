import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listProgressNoteSummaries } from "@/lib/data/progress-notes";

export const instant = false;

export default function DirectorNotesPage() {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading progress notes…</p>}>
      <DirectorNotes />
    </Suspense>
  );
}

async function DirectorNotes() {
  const actor = await getActor();
  const guard = pageGuard(actor, "CENTER_DIRECTOR");
  if (!guard.ok) redirect(guard.redirectTo);
  const notes = actor ? await listProgressNoteSummaries(actor) : null;
  if (!notes) redirect("/director");
  return (
    <Shell title="Progress notes" lede="You can read notes for this center. You cannot change them.">
      <p className="text-lg">
        <Link className="underline" href="/director">
          Back to the center home
        </Link>
      </p>
      {notes.length === 0 ? <p className="text-lg">No progress notes yet.</p> : null}
      <table className="hidden w-full table-fixed border-collapse text-left text-lg md:table">
        <thead>
          <tr className="border-b border-ink/20">
            <th className="px-2 py-3">Learner</th>
            <th className="px-2 py-3">Section</th>
            <th className="px-2 py-3">Tags</th>
          </tr>
        </thead>
        <tbody>
          {notes.map((note) => (
            <tr key={note.id} className="border-b border-ink/10">
              <td className="min-w-0 break-words px-2 py-3">
                <Link className="underline" href={`/director/notes/${note.id}`}>
                  {note.learnerCode} · {note.learnerName}
                </Link>
              </td>
              <td className="break-words px-2 py-3">{note.sectionName}</td>
              <td className="break-words px-2 py-3">
                {note.skillGaps.length > 0 ? note.skillGaps.join(", ") : "No skill tags"}
                {note.customTagName ? ` · ${note.customTagName}${note.customTagActive ? "" : " (no longer used)"}` : ""}
                {note.hasLegacyLabel ? " · earlier custom label on the note" : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="flex flex-col gap-3 md:hidden">
        {notes.map((note) => (
          <li key={note.id} className="min-w-0 rounded-xl border border-ink/15 p-3">
            <Link className="break-words text-lg underline" href={`/director/notes/${note.id}`}>
              {note.learnerCode} · {note.learnerName} · {note.sectionName}
            </Link>
            <p className="break-words text-base">
              {note.skillGaps.length > 0 ? note.skillGaps.join(", ") : "No skill tags"}
              {note.customTagName ? ` · ${note.customTagName}${note.customTagActive ? "" : " (no longer used)"}` : ""}
              {note.hasLegacyLabel ? " · earlier custom label on the note" : ""}
            </p>
          </li>
        ))}
      </ul>
    </Shell>
  );
}
