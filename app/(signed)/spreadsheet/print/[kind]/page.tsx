import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SpreadsheetReport } from "@/components/spreadsheet-report";
import { getActor } from "@/lib/auth/actor";
import { canOpenSpreadsheetTools, homeForRole } from "@/lib/auth/permissions";
import { loadSpreadsheetFile } from "@/lib/spreadsheet/load";
import type { SpreadsheetKind } from "@/lib/spreadsheet/build";

export const instant = false;

const KINDS = new Set<SpreadsheetKind>(["roster", "attendance", "gradebook"]);

export default function SpreadsheetPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string }>;
  searchParams: Promise<{ offering?: string; from?: string; to?: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-4 text-lg">Loading the printable report…</p>}>
      <Printable params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Printable({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string }>;
  searchParams: Promise<{ offering?: string; from?: string; to?: string }>;
}) {
  const actor = await getActor();
  if (!actor) redirect("/");
  if (!canOpenSpreadsheetTools(actor)) redirect(homeForRole(actor.role));
  const { kind } = await params;
  const query = await searchParams;
  if (!isKind(kind)) redirect("/spreadsheet?error=missing");
  let result;
  try {
    result = await loadSpreadsheetFile(actor, kind, {
      offeringId: query.offering ?? "",
      from: query.from ?? null,
      to: query.to ?? null,
    });
  } catch {
    redirect("/spreadsheet?error=failed");
  }
  if (!result.ok) redirect(`/spreadsheet?error=${result.code}#${kind}`);
  return (
    <main id="main-content">
      <SpreadsheetReport file={result.file} />
    </main>
  );
}

function isKind(value: string): value is SpreadsheetKind {
  return KINDS.has(value as SpreadsheetKind);
}
