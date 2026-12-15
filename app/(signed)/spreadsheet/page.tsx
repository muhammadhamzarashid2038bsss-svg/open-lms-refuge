import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SpreadsheetTools, spreadsheetPageError } from "@/components/spreadsheet-tools";
import { Shell } from "@/components/ui";
import { getActor } from "@/lib/auth/actor";
import { canOpenSpreadsheetTools, homeForRole } from "@/lib/auth/permissions";
import { listSpreadsheetOfferings } from "@/lib/spreadsheet/load";

export const instant = false;

export default function SpreadsheetPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading spreadsheet tools…</p>}>
      <SpreadsheetScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function SpreadsheetScreen({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const actor = await getActor();
  if (!actor) redirect("/");
  if (!canOpenSpreadsheetTools(actor)) redirect(homeForRole(actor.role));
  const params = await searchParams;
  const offerings = await listSpreadsheetOfferings(actor);
  const lede =
    actor.role === "CENTER_DIRECTOR"
      ? "Download a spreadsheet or open a print report for a group in your centre. This does not change any records."
      : "Download a spreadsheet or open a print report for a subject you teach. This does not change any records.";
  return (
    <Shell title="Spreadsheet tools" lede={lede}>
      <SpreadsheetTools offerings={offerings} error={spreadsheetPageError(params.error)} />
    </Shell>
  );
}
