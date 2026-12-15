import type { MessageKey } from "./messages-en";

export function spreadsheetErrorKey(code: string | undefined): MessageKey | null {
  switch (code) {
    case "denied":
      return "sheet.error.denied";
    case "dates":
      return "sheet.error.dates";
    case "range":
      return "sheet.error.range";
    case "missing":
      return "sheet.error.missing";
    case "failed":
      return "sheet.error.failed";
    default:
      return null;
  }
}
