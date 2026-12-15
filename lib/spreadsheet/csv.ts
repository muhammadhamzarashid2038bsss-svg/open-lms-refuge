// Staff spreadsheets are opened in Excel and in other spreadsheet programs on
// shared centre computers. Those programs disagree about commas, quotes, and
// the first character of a cell. This writer follows the CSV rules those
// programs share: UTF-8 with a byte-order mark, CRLF row endings, and quotes
// when a cell contains a comma, a quote, or a line break.
//
// A cell of text that starts with =, +, -, or @ is prefixed so the spreadsheet
// does not treat a learner's nickname as a formula. A real mark stays a number.
// There is no XLSX file. The repository's PDF library is for donor reports,
// and a second spreadsheet package would be a large download for a cheap phone.

const FORMULA_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^\d+(\.\d+)?$/;

export function csvField(value: string, numeric: boolean): string {
  if (numeric && (value === "" || PLAIN_NUMBER.test(value))) return value;
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

/// numericColumns are heading names whose cells are marks. Anything that is
/// not a plain number is written as text, so a stray formula cannot run.
export function toCsv(headings: readonly string[], rows: readonly (readonly string[])[]): string {
  const numeric = new Set(
    headings.flatMap((heading, index) => (heading === "maximum_marks" || heading === "recorded_marks" ? [index] : [])),
  );
  const lines = [headings.map((heading) => csvField(heading, false)).join(",")];
  for (const row of rows) {
    lines.push(row.map((cell, index) => csvField(cell, numeric.has(index))).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

/// Filenames stay ASCII. A group name in another script would break older
/// phones and some spreadsheet programs. The names themselves stay inside the
/// file, which is UTF-8. The centre name is left out: a centre can be named
/// after a person, and the group and subject already say which class this is.
export function spreadsheetFilename(input: {
  kind: "roster" | "attendance" | "gradebook";
  groupName: string;
  subjectTitle: string;
  madeOn: string;
  from?: string;
  to?: string;
}): string {
  const kind = input.kind === "roster" ? "learner-roster" : input.kind;
  const place = `${slug(input.groupName)}-${slug(input.subjectTitle)}`;
  if (input.kind === "attendance" && input.from && input.to) {
    return `${kind}-${place}-${input.from}-to-${input.to}.csv`;
  }
  return `${kind}-${place}-${input.madeOn}.csv`;
}

function slug(value: string): string {
  const cleaned = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24)
    .replace(/-+$/g, "");
  return cleaned.length > 0 ? cleaned : "group";
}
