import { getActor } from "@/lib/auth/actor";
import { commitSpreadsheetImport } from "@/lib/spreadsheet/import-db";
import { syncPostAllowed } from "@/lib/http/sync";

export async function POST(request: Request): Promise<Response> {
  if (!syncPostAllowed(request)) {
    return Response.json(
      { error: "This page cannot import a file." },
      { status: 403, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } },
    );
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json(
      { error: "The file could not be read." },
      { status: 400, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } },
    );
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json(
      { error: "Choose a CSV file." },
      { status: 400, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } },
    );
  }
  if (file.size > 256 * 1024) {
    return Response.json(
      { error: "The file is too large. Split it into a smaller sheet." },
      { status: 400, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } },
    );
  }
  const actor = await getActor();
  try {
    const result = await commitSpreadsheetImport(actor, {
      kind: typeof form.get("kind") === "string" ? String(form.get("kind")).trim() : "",
      offeringId: typeof form.get("offering") === "string" ? String(form.get("offering")).trim() : "",
      csv: await file.text(),
      confirm: typeof form.get("confirm") === "string" ? String(form.get("confirm")).trim() : "",
    });
    if (!result.ok) {
      return Response.json(
        { error: result.message },
        { status: result.status, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } },
      );
    }
    return Response.json(result.view, { headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } });
  } catch {
    return Response.json(
      { error: "The import could not be saved. If the check changed, nothing from this file was kept." },
      { status: 500, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } },
    );
  }
}
