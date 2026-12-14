// One flow: generate the CSV the export route already builds, show it, then
// offer that same file as a download. The route still requires a format
// field, so this form always sends csv. The PDF file builder stays on the
// route for its existing callers. This page does not ask for it.
//
// The form does not ask why a funder wants learner-level rows. That question
// lives in the section below, and only after the director chooses to record
// a requirement. Aggregate stays selected so a report can be generated
// without opening that section.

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
  const [notice, setNotice] = useState<{ variant: "success" | "error"; title: string; text: string } | null>(null);
  // The shared notice hides itself after a few seconds. A later click with the
  // same words must show it again, so each result gets a new key.
  const [noticeKey, setNoticeKey] = useState(0);
  const [generated, setGenerated] = useState<{ text: string; filename: string; view: GrantReportViewModel } | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setNotice(null);
    setNoticeKey((key) => key + 1);
    try {
      const response = await fetch(form.action, { method: "POST", body: new FormData(form), credentials: "same-origin" });
      const disposition = response.headers.get("content-disposition") ?? "";
      if (!disposition.includes("attachment")) {
        window.location.assign(response.url);
        return;
      }
      const filename = filenameFromDisposition(disposition);
      const type = response.headers.get("content-type") ?? "";
      // A PDF body cannot fill these tables. Leave the previous report in
      // place and do not save that file from this page.
      if (filename.endsWith(".pdf") || type.includes("pdf")) {
        setNotice({
          variant: "error",
          title: "Not shown",
          text: "This page shows the CSV report. The PDF file was not downloaded.",
        });
        setNoticeKey((key) => key + 1);
        return;
      }
      const text = await response.text();
      setGenerated({ text, filename, view: reportViewFromCsv(text) });
      setNotice({
        variant: "success",
        title: "Report ready",
        text: "The report is shown below. Download CSV saves this same file.",
      });
      setNoticeKey((key) => key + 1);
    } catch {
      setNotice({
        variant: "error",
        title: "Not shown",
        text: "The report could not be shown. Nothing new was calculated on this page.",
      });
      setNoticeKey((key) => key + 1);
    } finally {
      setPending(false);
    }
  }

  function onDownloadCsv() {
    if (!generated || pending) return;
    try {
      downloadText(generated.text, generated.filename);
      setNotice({
        variant: "success",
        title: "CSV saved",
        text: `The file ${generated.filename} was sent to your downloads. It is the CSV from this report.`,
      });
      setNoticeKey((key) => key + 1);
    } catch {
      setNotice({
        variant: "error",
        title: "Not saved",
        text: "The CSV could not be saved from this page.",
      });
      setNoticeKey((key) => key + 1);
    }
  }

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-4 print:hidden">
      <h2 className="text-2xl font-semibold">Generate a report</h2>
      <p className="text-lg leading-7">An aggregate report is ready to download. It does not need a funder requirement.</p>
      {formError ? <Alert result variant="error" title="Not saved">{formError}</Alert> : null}
      {notice ? (
        <Alert key={noticeKey} result variant={notice.variant} title={notice.title}>
          {notice.text}
        </Alert>
      ) : null}
      <form className="flex flex-col gap-4" method="post" action="/api/export" onSubmit={onSubmit}>
        <input type="hidden" name="returnTo" value="page" />
        {/* The export route still checks this field. The page always asks for the CSV the report view reads. */}
        <input type="hidden" name="format" value="csv" />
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
          {pending ? "Preparing the report…" : "Generate report"}
        </button>
      </form>
      </div>
      {generated ? (
        <GrantReportView view={generated.view} onDownloadCsv={onDownloadCsv} busy={pending} />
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
  // The link has to be in the page, and the blob address has to stay alive
  // until the browser starts the save. Removing either one drops the file.
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 15000);
}
