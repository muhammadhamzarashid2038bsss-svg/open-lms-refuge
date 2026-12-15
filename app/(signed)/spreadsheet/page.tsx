import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SpreadsheetImport } from "@/components/spreadsheet-import";
import { SpreadsheetTools } from "@/components/spreadsheet-tools";
import { LoadingLine } from "@/components/i18n/loading-line";
import { Shell } from "@/components/ui";
import { getTranslator } from "@/lib/i18n/server";
import { getActor } from "@/lib/auth/actor";
import { canOpenSpreadsheetTools, homeForRole } from "@/lib/auth/permissions";
import { listSpreadsheetOfferings } from "@/lib/spreadsheet/load";

export const instant = false;

export default async function SpreadsheetPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<LoadingLine label="page.spreadsheet.loading" />}>
      <SpreadsheetScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function SpreadsheetScreen({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const actor = await getActor();
  if (!actor) redirect("/");
  if (!canOpenSpreadsheetTools(actor)) redirect(homeForRole(actor.role));
  const params = await searchParams;
  const { t } = await getTranslator();
  const offerings = await listSpreadsheetOfferings(actor);
  const lede = actor.role === "CENTER_DIRECTOR" ? t("page.spreadsheet.directorLede") : t("page.spreadsheet.teacherLede");
  return (
    <Shell title={t("page.spreadsheet.title")} lede={lede}>
      <SpreadsheetTools offerings={offerings} error={params.error ?? null} />
      {actor.role === "TEACHER" || actor.role === "CENTER_DIRECTOR" ? (
        <SpreadsheetImport role={actor.role} offerings={offerings} />
      ) : null}
    </Shell>
  );
}
