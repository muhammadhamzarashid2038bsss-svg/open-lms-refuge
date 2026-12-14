// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ExportDownloadForm } from "../components/export-download-form";
import { exportFilename, grantExportCsv, grantExportRows } from "../lib/export/csv";
import { displayFigure, groupLabel, parseGrantExportCsv, reportViewFromCsv } from "../lib/export/report-view";
import { EXPORT_LIMITATION, type GrantExport } from "../lib/export/types";
import { GrantReportView } from "../components/grant-report-view";

const report = {
  kind: "grant-export",
  centerName: "Demo Learning Center",
  mode: "aggregate",
  reportId: "11111111-1111-4111-8111-111111111111",
  periodStart: "2026-01-01",
  periodEnd: "2026-03-31",
  asOf: "2026-04-01",
  suppressionMin: 5,
  pseudonymScope: "report",
  limitation: EXPORT_LIMITATION,
  registeredLearners: 20,
  retentionCohort: 12,
  retainedLearners: 10,
  retentionRate: "83.3%",
  attendance: {
    learners: 18,
    confirmed: 40,
    eligible: 48,
    rate: "83.3%",
    coverage: "<5",
  },
  assignmentCompletion: {
    learners: "<5",
    completed: "<5",
    expected: "<5",
    rate: "<5",
  },
  breakdowns: [
    {
      dimension: "ageBand",
      rows: [
        { value: "AGE_12_14", learners: 8 },
        { value: "AGE_6_8", learners: "<5" },
      ],
    },
    {
      dimension: "gender",
      rows: [
        { value: "FEMALE", learners: 11 },
        { value: "NOT_RECORDED", learners: 6 },
      ],
    },
  ],
  learners: [{ pseudonym: "learner-secret-row" }],
} satisfies GrantExport;

describe("grant report view", () => {
  it("maps export codes to readable labels and writes a hidden count in words", () => {
    expect(groupLabel("AGE_12_14")).toBe("12 to 14");
    expect(groupLabel("AGE_6_8")).toBe("6 to 8");
    expect(groupLabel("UNDER_6")).toBe("Under 6");
    expect(groupLabel("AGE_25_PLUS")).toBe("25 and over");
    expect(groupLabel("NONBINARY")).toBe("Non-binary");
    expect(groupLabel("PREFER_NOT_TO_SAY")).toBe("Prefer not to say");
    expect(groupLabel("NOT_RECORDED")).toBe("Not recorded");
    expect(displayFigure("<5", 5)).toBe("Hidden (fewer than 5)");
    expect(displayFigure("83.3%", 5)).toBe("83.3%");
    expect(displayFigure("20", 5)).toBe("20");
  });

  it("shows the same numbers the CSV file contains", () => {
    const csv = grantExportCsv(report);
    const rows = grantExportRows(report);
    expect(parseGrantExportCsv(csv)).toEqual(rows);
    const view = reportViewFromCsv(csv);
    for (const line of [...view.keyFigures, ...view.counts]) {
      const match = rows.find((row) => row.record === "count" && row.metric === line.metric);
      expect(match?.value).toBe(line.source);
      expect(line.shown).toBe(line.source === "<5" ? "Hidden (fewer than 5)" : line.source);
    }
    expect(view.ageRows.find((row) => row.code === "AGE_12_14")?.source).toBe("8");
    expect(view.ageRows.find((row) => row.code === "AGE_6_8")?.shown).toBe("Hidden (fewer than 5)");
    expect(view.ageRows.find((row) => row.code === "UNDER_6")?.source).toBeNull();
    expect(view.ageRows.map((row) => row.label)).toEqual([
      "Under 6",
      "6 to 8",
      "9 to 11",
      "12 to 14",
      "15 to 17",
      "18 to 24",
      "25 and over",
    ]);
    expect(view.genderRows.find((row) => row.code === "NOT_RECORDED")?.shown).toBe("6");
    expect(view.ageTotal.source).toBe("20");
    expect(view.limitation).toBe(EXPORT_LIMITATION);
    expect(view.keyFigures.find((row) => row.label === "Attendance rate")?.shown).toBe("83.3%");
    expect(view.keyFigures.find((row) => row.label === "Attendance coverage")?.shown).toBe("Hidden (fewer than 5)");

    const html = renderToStaticMarkup(<GrantReportView view={view} onDownloadCsv={() => undefined} />);
    expect(html).toContain("Grant Report: Demo Learning Center");
    expect(html).toContain("Hidden (fewer than 5)");
    expect(html).toContain("83.3%");
    expect(html).toContain(EXPORT_LIMITATION);
    expect(html).toContain("The hiding threshold for this report is 5.");
    expect(html).toContain("Type: Aggregate");
    expect(html).not.toContain("learner-secret-row");
    expect(html).not.toContain("AGE_12_14");
    expect(html).not.toContain("NOT_RECORDED");
    expect(html).toContain("Save as PDF");
    expect(html).toContain("Download CSV");
  });

  it("offers no format radios, and Download CSV saves the export route's CSV bytes", async () => {
    const csv = grantExportCsv(report);
    const filename = exportFilename(report.periodStart, report.periodEnd, "csv");
    expect(filename).toBe("grant-export-2026-01-01-to-2026-03-31.csv");
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = init.body as FormData;
      expect(body.get("format")).toBe("csv");
      expect(body.get("periodStart")).toBe("2026-01-01");
      expect(body.get("periodEnd")).toBe("2026-03-31");
      return new Response(csv, {
        status: 200,
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="${filename}"`,
        },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const blobs = new Map<string, Blob>();
    const createObjectURL = URL.createObjectURL;
    const revokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = (blob: Blob) => {
      const url = `blob:grant-export-${blobs.size}`;
      blobs.set(url, blob);
      return url;
    };
    URL.revokeObjectURL = () => undefined;
    const saved: Array<{ filename: string; text: string }> = [];
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      const blob = blobs.get(this.href);
      if (this.download && blob) {
        void blob.text().then((text) => saved.push({ filename: this.download, text }));
      }
    };
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root: Root = createRoot(container);
    try {
      await act(async () => {
        root.render(
          <ExportDownloadForm
            centerId={null}
            centerName="Demo Learning Center"
            from={report.periodStart}
            to={report.periodEnd}
            mode="aggregate"
            formError={null}
            offered={false}
            warning={null}
            confirmationLabel={null}
            confirmationError={null}
            requirements={[]}
            initialRequirementId=""
          />,
        );
      });
      expect(container.querySelector("input[type='radio'][name='format']")).toBeNull();
      expect(container.textContent).not.toContain("Download report");
      const generate = Array.from(container.querySelectorAll("button")).find((button) => button.textContent === "Generate report");
      expect(generate).toBeInstanceOf(HTMLButtonElement);
      await act(async () => {
        generate?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      expect(fetchMock).toHaveBeenCalledOnce();
      expect(container.textContent).toContain("Report ready");
      expect(container.textContent).toContain("Grant Report: Demo Learning Center");
      const download = Array.from(container.querySelectorAll("button")).find((button) => button.textContent === "Download CSV");
      expect(download).toBeInstanceOf(HTMLButtonElement);
      await act(async () => {
        download?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      expect(saved).toHaveLength(1);
      expect(saved[0]?.filename).toBe(filename);
      expect(saved[0]?.text).toBe(csv);
      expect(saved[0]?.text).toBe(grantExportCsv(report));
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      HTMLAnchorElement.prototype.click = click;
      URL.createObjectURL = createObjectURL;
      URL.revokeObjectURL = revokeObjectURL;
      vi.unstubAllGlobals();
    }
  });
});
