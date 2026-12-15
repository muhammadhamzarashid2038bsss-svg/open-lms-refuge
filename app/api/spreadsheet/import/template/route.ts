import { getActor } from "@/lib/auth/actor";
import { canOpenSpreadsheetTools } from "@/lib/auth/permissions";
import { canImportRoster } from "@/lib/spreadsheet/access";
import { ATTENDANCE_HEADINGS, ROSTER_HEADINGS } from "@/lib/spreadsheet/build";
import { toCsv } from "@/lib/spreadsheet/csv";
import { GRADEBOOK_IMPORT_BLOCK } from "@/lib/spreadsheet/import-messages";

export async function GET(request: Request): Promise<Response> {
  const actor = await getActor();
  if (!actor || !canOpenSpreadsheetTools(actor)) {
    return Response.json(
      { error: "You cannot import a spreadsheet." },
      { status: 403, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } },
    );
  }
  const kind = new URL(request.url).searchParams.get("kind");
  if (kind === "gradebook") {
    return Response.json(
      { error: GRADEBOOK_IMPORT_BLOCK },
      { status: 403, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } },
    );
  }
  if (kind === "roster") {
    if (!canImportRoster(actor)) {
      return Response.json(
        { error: "A teacher cannot change who is in a group. The centre director can import a roster." },
        { status: 403, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } },
      );
    }
    return csvResponse("learner-roster-template.csv", toCsv(ROSTER_HEADINGS, []));
  }
  if (kind === "attendance") return csvResponse("attendance-template.csv", toCsv(ATTENDANCE_HEADINGS, []));
  return Response.json(
    { error: "That import was not found." },
    { status: 404, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } },
  );
}

function csvResponse(filename: string, body: string): Response {
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
