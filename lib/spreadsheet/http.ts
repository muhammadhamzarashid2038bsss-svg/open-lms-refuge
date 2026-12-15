// The file is built on the server for the signed-in caller. The browser must
// not keep a copy in its cache: the next person on a shared phone could open
// a downloaded learner list from the history. no-store is set on the file and
// on every refusal.

import type { SpreadsheetFailure } from "./access";
import type { SpreadsheetFile } from "./build";

const SAFE_FILENAME = /^[a-z0-9]+(?:-[a-z0-9]+)*\.csv$/;

export function spreadsheetFileResponse(file: SpreadsheetFile): Response {
  if (!SAFE_FILENAME.test(file.filename)) {
    return spreadsheetJson({ status: 500, message: "The spreadsheet could not be created.", code: "failed", ok: false });
  }
  return new Response(file.csv, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${file.filename}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

export function spreadsheetFailureResponse(
  request: Request,
  failure: SpreadsheetFailure,
  view: string | null,
  section: string | null,
): Response {
  if (view !== "page") return spreadsheetJson(failure);
  if (failure.code === "signin") return redirectNoStore(new URL("/", request.url));
  const query = new URLSearchParams();
  query.set("error", failure.code);
  const anchor = section === "roster" || section === "attendance" || section === "gradebook" ? section : "roster";
  return redirectNoStore(new URL(`/spreadsheet?${query.toString()}#${anchor}`, request.url));
}

function redirectNoStore(url: URL): Response {
  return new Response(null, {
    status: 303,
    headers: { location: url.toString(), "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}

function spreadsheetJson(failure: SpreadsheetFailure): Response {
  return Response.json(
    { error: failure.message },
    {
      status: failure.status,
      headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" },
    },
  );
}
