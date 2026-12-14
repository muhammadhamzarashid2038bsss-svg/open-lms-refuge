"use client";

import { useEffect } from "react";
import { secondaryButtonClass } from "./ui";
import type { GrantReportView, ReportGroupLine, ReportLine } from "@/lib/export/report-view";

export function GrantReportView({
  view,
  onDownloadCsv,
  busy = false,
}: {
  view: GrantReportView;
  onDownloadCsv: () => void;
  busy?: boolean;
}) {
  useEffect(() => {
    document.body.classList.add("grant-report-open");
    return () => document.body.classList.remove("grant-report-open");
  }, []);

  return (
    <article className="grant-report flex min-w-0 flex-col gap-5 rounded-2xl border border-line bg-card p-4 text-ink shadow-sm sm:p-6">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-balance sm:text-2xl">Grant Report: {view.centerName}</h2>
          <p className="mt-1 text-base text-pretty">
            <time dateTime={view.periodStart}>{showDay(view.periodStart)}</time>
            {" to "}
            <time dateTime={view.periodEnd}>{showDay(view.periodEnd)}</time>
            {". Data as of "}
            <time dateTime={view.asOf}>{showDay(view.asOf)}</time>
            {"."}
          </p>
        </div>
        <div className="flex w-full min-w-0 flex-col gap-2 print:hidden sm:w-auto sm:flex-row">
          <button className={`${secondaryButtonClass} disabled:opacity-60`} type="button" onClick={onDownloadCsv} disabled={busy}>
            Download CSV
          </button>
          <button className={`${secondaryButtonClass} disabled:opacity-60`} type="button" onClick={() => window.print()} disabled={busy}>
            Save as PDF
          </button>
        </div>
      </div>
      <p className="max-w-prose text-base leading-normal text-pretty">{view.summary[0]}</p>
      <p className="max-w-prose text-base leading-normal text-pretty">{view.summary[1]}</p>
      <FigureTable title="Key figures" rows={view.keyFigures} />
      <FigureTable title="Counts behind the rates" rows={view.counts} />
      <GroupTable title="Learners by age group" rows={view.ageRows} total={view.ageTotal} />
      <GroupTable title="Learners by gender" rows={view.genderRows} />
      <section className="flex flex-col gap-2">
        <h3 className="text-lg font-semibold">Privacy and limits</h3>
        <p className="max-w-prose text-base leading-normal text-pretty">{view.limitation}</p>
        <p className="text-base">The hiding threshold for this report is {view.suppressionMin}.</p>
      </section>
      <section className="flex flex-col gap-1 text-base">
        <h3 className="text-lg font-semibold">About this report</h3>
        <p>Center: {view.centerName}</p>
        <p>Type: {view.modeLabel}</p>
        <p className="break-all">Report ID: {view.reportId}</p>
      </section>
    </article>
  );
}

function FigureTable({ title, rows }: { title: string; rows: ReportLine[] }) {
  return (
    <section className="grant-report-block flex min-w-0 flex-col gap-2">
      <h3 className="text-lg font-semibold">{title}</h3>
      <div className="min-w-0 overflow-x-auto">
        <table className="w-full border-collapse text-base">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="py-2 pr-3 font-semibold">Measure</th>
              <th scope="col" className="py-2 text-right font-semibold">Number</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-line align-top">
                <th scope="row" className="py-3 pr-3 text-left font-medium">
                  {row.label}
                  <span className="mt-1 block text-sm font-normal text-pretty text-muted">{row.measures}</span>
                </th>
                <td className="py-3 text-right font-semibold whitespace-nowrap tabular-nums">{row.shown}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function GroupTable({ title, rows, total }: { title: string; rows: ReportGroupLine[]; total?: ReportLine }) {
  return (
    <section className="grant-report-block flex min-w-0 flex-col gap-2">
      <h3 className="text-lg font-semibold">{title}</h3>
      <div className="min-w-0 overflow-x-auto">
        <table className="w-full border-collapse text-base">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="py-2 pr-3 font-semibold">Group</th>
              <th scope="col" className="py-2 text-right font-semibold">Learners</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.code} className="border-b border-line">
                <th scope="row" className="py-2 pr-3 text-left font-medium">{row.label}</th>
                <td className="py-2 text-right whitespace-nowrap tabular-nums">{row.shown}</td>
              </tr>
            ))}
            {total ? (
              <tr>
                <th scope="row" className="py-2 pr-3 text-left font-semibold">Total</th>
                <td className="py-2 text-right font-semibold whitespace-nowrap tabular-nums">{total.shown}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function showDay(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}
