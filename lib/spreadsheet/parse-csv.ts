// Reads a staff CSV before any database work. The parser accepts the files
// this app writes (UTF-8, a byte-order mark, CRLF, quoted commas and quotes)
// and the same shape from Excel or Google Sheets. It does not evaluate a
// cell. A value that starts like a formula stays text.

const FORMULA_START = /^[=+\-@\t\r]/;

export const MAX_IMPORT_BYTES = 256 * 1024;
export const MAX_IMPORT_ROWS = 400;

export function displayCell(value: string): string {
  const text = value.replace(/^\uFEFF/, "");
  return FORMULA_START.test(text) ? `'${text}` : text;
}

export function parseCsv(text: string): { ok: true; rows: string[][] } | { ok: false; message: string } {
  const source = text.replace(/^\uFEFF/, "");
  if (source.includes("\0")) return { ok: false, message: "The file could not be read." };
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index] ?? "";
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      if (cell.length > 0) return { ok: false, message: "The file could not be read." };
      quoted = true;
      continue;
    }
    if (char === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (char === "\r" && source[index + 1] === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      index += 1;
      continue;
    }
    if (char === "\n" || char === "\r") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += char;
  }
  if (quoted) return { ok: false, message: "The file could not be read." };
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return { ok: true, rows: rows.filter((item) => item.some((value) => value.trim() !== "")) };
}

export function readImportTable(
  text: string,
  headings: readonly string[],
): { ok: true; rows: { line: number; cells: Record<string, string> }[] } | { ok: false; message: string } {
  if (Buffer.byteLength(text) > MAX_IMPORT_BYTES) {
    return { ok: false, message: "The file is too large. Split it into a smaller sheet." };
  }
  const parsed = parseCsv(text);
  if (!parsed.ok) return parsed;
  const [header, ...body] = parsed.rows;
  if (!header) return { ok: false, message: "The file needs a heading row." };
  const names = header.map((item) => item.trim());
  if (names.length !== headings.length || headings.some((heading, index) => names[index] !== heading)) {
    return {
      ok: false,
      message: `Use the template headings: ${headings.join(", ")}.`,
    };
  }
  if (body.length > MAX_IMPORT_ROWS) {
    return { ok: false, message: `A file can have at most ${MAX_IMPORT_ROWS} rows.` };
  }
  const rows = body.map((cells, index) => {
    const record: Record<string, string> = {};
    headings.forEach((heading, cellIndex) => {
      record[heading] = (cells[cellIndex] ?? "").trim();
    });
    return { line: index + 2, cells: record };
  });
  if (rows.length === 0) return { ok: false, message: "The file has no data rows." };
  return { ok: true, rows };
}
