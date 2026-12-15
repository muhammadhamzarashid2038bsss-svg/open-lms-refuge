import Link from "next/link";
import { PrintButton } from "./print-button";
import type { SpreadsheetFile } from "@/lib/spreadsheet/build";

/// The print page is the report itself. Navigation stays off this route.
/// Buttons use print:hidden so they disappear in the browser print dialog
/// and in Save as PDF. Row classes ask the browser not to split a learner
/// across two pages. Some printers still split a row; the request is the
/// practical limit of ordinary browser printing.
export function SpreadsheetReport({ file }: { file: SpreadsheetFile }) {
  return (
    <article className="spreadsheet-print mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-4 bg-white px-4 py-6 text-zinc-950">
      <div className="flex flex-col gap-3 print:hidden">
        <p className="text-base leading-6">
          Use the browser print dialog to print this page or save a PDF. The menu is not part of this page.
        </p>
        <p>
          <Link className="text-base underline" href="/spreadsheet">
            Back to Spreadsheet tools
          </Link>
        </p>
        <PrintButton />
      </div>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{file.title}</h1>
        <p className="text-base">{file.centerName}</p>
        <p className="text-base">Group: {file.groupName}</p>
        <p className="text-base">Subject: {file.subjectTitle}</p>
        {file.dateLine ? <p className="text-base">Dates: {file.dateLine}</p> : null}
        <p className="text-base">Prepared {file.preparedOn}</p>
      </header>
      <p className="max-w-prose text-base leading-6">{file.scope}</p>
      {file.rows.length === 0 ? (
        <p className="text-base">No records in this selection.</p>
      ) : (
        <table className="w-full border-collapse text-left text-sm">
          <thead className="[display:table-header-group]">
            <tr>
              {file.printHeadings.map((heading) => (
                <th key={heading} className="border-b border-zinc-400 px-2 py-2 align-bottom font-semibold">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {file.rows.map((row, index) => (
              <tr key={`${index}-${row.join("|")}`} className="break-inside-avoid [page-break-inside:avoid]">
                {row.map((cell, cellIndex) => (
                  <td key={`${file.printHeadings[cellIndex] ?? cellIndex}-${index}`} className="border-b border-zinc-300 px-2 py-2 align-top break-words">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </article>
  );
}
