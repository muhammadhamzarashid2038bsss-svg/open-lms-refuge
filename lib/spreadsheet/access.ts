// The download and the print page both call this before they read rows.
// Hiding the menu is not the check. A changed address is refused here.
// The lookup also limits the database read to the caller's centre, and, for a
// teacher, to an offering id that is already on their assignment list.

import type { Actor } from "../auth/permissions";
import { canExportSpreadsheet, canOpenSpreadsheetTools } from "../auth/permissions";
import { isUuid } from "../lms/timetable";

export const SPREADSHEET_DENIED = "You cannot export this subject.";
export const SPREADSHEET_NOT_FOUND = "That subject was not found.";
export const SPREADSHEET_SIGN_IN = "Sign in required.";

export type SpreadsheetFailure = {
  ok: false;
  status: 400 | 401 | 403 | 404 | 500;
  message: string;
  code: "denied" | "dates" | "range" | "missing" | "failed" | "signin";
};

export type OfferingLookup = {
  id: string;
  section: { centerId: string };
};

export function beginSpreadsheetExport(actor: Actor | null): { ok: true } | SpreadsheetFailure {
  if (!actor) return { ok: false, status: 401, message: SPREADSHEET_SIGN_IN, code: "signin" };
  if (!canOpenSpreadsheetTools(actor)) return { ok: false, status: 403, message: SPREADSHEET_DENIED, code: "denied" };
  return { ok: true };
}

/// Null means the caller is not allowed to ask for this id, so the database
/// is not queried. A teacher who is not assigned to the offering never reaches
/// another teacher's rows.
export function spreadsheetOfferingLookup(actor: Actor, offeringId: string): OfferingLookup | null {
  if (!canOpenSpreadsheetTools(actor)) return null;
  if (actor.role === "TEACHER" && !actor.assignedOfferingIds.includes(offeringId)) return null;
  return { id: offeringId, section: { centerId: actor.centerId } };
}

export function spreadsheetTarget(
  actor: Actor,
  offeringId: string,
): { ok: true; where: OfferingLookup } | SpreadsheetFailure {
  if (!isUuid(offeringId)) {
    return { ok: false, status: 404, message: SPREADSHEET_NOT_FOUND, code: "missing" };
  }
  const where = spreadsheetOfferingLookup(actor, offeringId);
  if (!where) return { ok: false, status: 403, message: SPREADSHEET_DENIED, code: "denied" };
  return { ok: true, where };
}

/// Enrolment changes who is in the group, which is centre work. A teacher of
/// one subject must not add or remove learners for every subject in that group.
export function canImportRoster(actor: Actor): boolean {
  return canOpenSpreadsheetTools(actor) && actor.role === "CENTER_DIRECTOR";
}

/// Attendance import uses the same subject rule as the export. The file does
/// not get to name a centre or a teacher.
export function canImportAttendance(
  actor: Actor,
  offering: { id: string; centerId: string; active: boolean },
): boolean {
  return canExportSpreadsheet(actor, offering);
}

export function gateSpreadsheetExport(
  actor: Actor,
  offering: { id: string; centerId: string; active: boolean } | null,
): { ok: true } | SpreadsheetFailure {
  if (!offering) return { ok: false, status: 404, message: SPREADSHEET_NOT_FOUND, code: "missing" };
  if (!canExportSpreadsheet(actor, offering)) {
    return { ok: false, status: 403, message: SPREADSHEET_DENIED, code: "denied" };
  }
  return { ok: true };
}
