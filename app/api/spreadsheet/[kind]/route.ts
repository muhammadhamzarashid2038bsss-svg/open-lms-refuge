import { getActor } from "@/lib/auth/actor";
import type { SpreadsheetKind } from "@/lib/spreadsheet/build";
import { spreadsheetFailureResponse, spreadsheetFileResponse } from "@/lib/spreadsheet/http";
import { loadSpreadsheetFile } from "@/lib/spreadsheet/load";

const KINDS = new Set<SpreadsheetKind>(["roster", "attendance", "gradebook"]);

export async function GET(request: Request, context: { params: Promise<{ kind: string }> }): Promise<Response> {
  const { kind } = await context.params;
  const url = new URL(request.url);
  const view = url.searchParams.get("view");
  const section = url.searchParams.get("section");
  if (!isKind(kind)) {
    return spreadsheetFailureResponse(
      request,
      { ok: false, status: 404, message: "That spreadsheet was not found.", code: "missing" },
      view,
      section,
    );
  }
  const actor = await getActor();
  try {
    const result = await loadSpreadsheetFile(actor, kind, {
      offeringId: url.searchParams.get("offering") ?? "",
      from: url.searchParams.get("from"),
      to: url.searchParams.get("to"),
    });
    if (!result.ok) return spreadsheetFailureResponse(request, result, view, section);
    return spreadsheetFileResponse(result.file);
  } catch {
    return spreadsheetFailureResponse(
      request,
      { ok: false, status: 500, message: "The spreadsheet could not be created.", code: "failed" },
      view,
      section,
    );
  }
}

function isKind(value: string): value is SpreadsheetKind {
  return KINDS.has(value as SpreadsheetKind);
}
