import { getActor } from "@/lib/auth/actor";
import { previewSpreadsheetImport } from "@/lib/spreadsheet/import-db";
import { syncPostAllowed } from "@/lib/http/sync";

export async function POST(request: Request): Promise<Response> {
  if (!syncPostAllowed(request)) return importJson(403, "This page cannot import a file.");
  const form = await readForm(request);
  if (!form.ok) return importJson(form.status, form.message);
  const actor = await getActor();
  try {
    const result = await previewSpreadsheetImport(actor, form.input);
    if (!result.ok) return importJson(result.status, result.message);
    return Response.json(result.view, { headers: noStore() });
  } catch {
    return importJson(500, "The preview could not be created. Nothing was saved.");
  }
}

async function readForm(
  request: Request,
): Promise<{ ok: true; input: { kind: string; offeringId: string; csv: string } } | { ok: false; status: number; message: string }> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return { ok: false, status: 400, message: "The file could not be read." };
  }
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, status: 400, message: "Choose a CSV file." };
  if (file.size > 256 * 1024) return { ok: false, status: 400, message: "The file is too large. Split it into a smaller sheet." };
  const csv = await file.text();
  return {
    ok: true,
    input: { kind: text(form.get("kind")), offeringId: text(form.get("offering")), csv },
  };
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

function importJson(status: number, message: string): Response {
  return Response.json({ error: message }, { status, headers: noStore() });
}

function noStore(): HeadersInit {
  return { "cache-control": "no-store", "x-content-type-options": "nosniff" };
}
