// The ordinary download. It does not ask why a funder wants learner-level
// rows. That question lives in the section below, and only after the director
// chooses to record a requirement. Aggregate stays selected so a report can be
// downloaded without opening that section.
//
// With JavaScript, a CSV response is shown on the page and the same bytes
// stay available as the download. The server still builds that file. A PDF
// choice still downloads the file, because the on-screen tables read the CSV.

"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/src/components/ui/alert";
import { reportViewFromCsv, type GrantReportView as GrantReportViewModel } from "@/lib/export/report-view";
import { GrantReportView } from "./grant-report-view";
import { ExportReportChoice } from "./export-report-choice";
import { buttonClass, inputClass, labelClass } from "./ui";

export function ExportDownloadForm({
  centerId,
  centerName,
  from,
  to,
  format,
  mode,
  formError,
  offered,
  warning,
  confirmationLabel,
  confirmationError,
  requirements,
  initialRequirementId,
}: {
  centerId: string | null;
  centerName: string | null;
  from: string;
  to: string;
  format: "csv" | "pdf";
  mode: "aggregate" | "pseudonymized";
  formError: string | null;
  offered: boolean;
  warning: string | null;
  confirmationLabel: string | null;
  confirmationError: string | null;
  requirements: Array<{ id: string; requirementReference: string; crossReportLinkage: boolean }>;
  initialRequirementId: string;
}) {
  const [pending, setPending] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<{ text: string; filename: string; view: GrantReportViewModel } | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setLocalError(null);
    try {
      const response = await fetch(form.action, { method: "POST", body: new FormData(form), credentials: "same-origin" });
      const disposition = response.headers.get("content-disposition") ?? "";
      if (!disposition.includes("attachment")) {
        window.location.assign(response.url);
        return;
      }
      const filename = filenameFromDisposition(disposition);
      if (filename.endsWith(".pdf") || (response.headers.get("content-type") ?? "").includes("pdf")) {
        downloadBlob(await response.blob(), filename);
        setGenerated(null);
        return;
      }
      const text = await response.text();
      setGenerated({ text, filename, view: reportViewFromCsv(text) });
    } catch {
      setLocalError("The report could not be shown. Nothing new was calculated on this page.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-4 print:hidden">
      <h2 className="text-2xl font-semibold">Generate a report</h2>
      <p className="text-lg leading-7">An aggregate report is ready to download. It does not need a funder requirement.</p>
      {formError ? <Alert result variant="error" title="Not saved">{formError}</Alert> : null}
      {localError ? <Alert result variant="error" title="Not saved">{localError}</Alert> : null}
      <form className="flex flex-col gap-4" method="post" action="/api/export" onSubmit={onSubmit}>
        <input type="hidden" name="returnTo" value="page" />
        {centerId ? <input type="hidden" name="centerId" value={centerId} /> : null}
        {centerName ? <p className="text-lg">{centerName}</p> : null}
        <fieldset className="flex flex-col gap-3">
          <legend className="text-base font-medium">Reporting period</legend>
          <label className={labelClass}>
            From
            <input className={inputClass} type="date" name="periodStart" required defaultValue={from} />
          </label>
          <label className={labelClass}>
            To
            <input className={inputClass} type="date" name="periodEnd" required defaultValue={to} />
          </label>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-base font-medium">Format</legend>
          <label className="flex min-h-12 items-center gap-3 text-lg">
            <input type="radio" name="format" value="csv" defaultChecked={format !== "pdf"} />
            CSV
          </label>
          <label className="flex min-h-12 items-center gap-3 text-lg">
            <input type="radio" name="format" value="pdf" defaultChecked={format === "pdf"} />
            PDF
          </label>
        </fieldset>
        <ExportReportChoice
          offered={offered}
          warning={warning}
          confirmationLabel={confirmationLabel}
          initialMode={mode}
          confirmationError={confirmationError}
          requirements={requirements}
          initialRequirementId={initialRequirementId}
        />
        <button className={buttonClass} type="submit" disabled={pending}>
          {pending ? "Preparing the report…" : "Download report"}
        </button>
      </form>
      </div>
      {generated ? (
        <GrantReportView
          view={generated.view}
          onDownloadCsv={() => downloadText(generated.text, generated.filename)}
        />
      ) : null}
    </section>
  );
}

function filenameFromDisposition(header: string): string {
  const match = /filename="([^"]+)"/.exec(header);
  return match?.[1] ?? "grant-export.csv";
}

function downloadText(text: string, filename: string) {
  downloadBlob(new Blob([text], { type: "text/csv;charset=utf-8" }), filename);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
