"use client";

import { useState } from "react";
import { useT } from "@/components/i18n/locale-provider";
import { GRADEBOOK_IMPORT_BLOCK } from "@/lib/spreadsheet/import-messages";
import type { ImportPreview } from "@/lib/spreadsheet/import-plan";
import { ImportResult } from "./spreadsheet-import-result";
import { buttonClass, inputClass, labelClass, secondaryButtonClass } from "./ui";

type Choice = { id: string; label: string };

export function SpreadsheetImport({
  role,
  offerings,
}: {
  role: "TEACHER" | "CENTER_DIRECTOR";
  offerings: readonly Choice[];
}) {
  const t = useT();
  const [kind, setKind] = useState<"roster" | "attendance" | "gradebook">("attendance");
  const [offering, setOffering] = useState(offerings[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [summary, setSummary] = useState<ImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const rosterBlocked = role !== "CENTER_DIRECTOR";
  const noSubject = kind === "attendance" && offerings.length === 0;
  const blocked = kind === "gradebook" || (kind === "roster" && rosterBlocked) || noSubject;

  async function send(path: string, confirmed: boolean) {
    if (!file) {
      setError(t("sheet.chooseCsv"));
      return;
    }
    setBusy(true);
    setError(null);
    const body = new FormData();
    body.set("kind", kind);
    body.set("offering", offering);
    body.set("file", file);
    if (confirmed) body.set("confirm", "yes");
    try {
      const response = await fetch(path, { method: "POST", body });
      const payload = (await response.json()) as ImportPreview & { error?: string };
      if (!response.ok) {
        setError(payload.error ?? t("sheet.checkFailed"));
        return;
      }
      if (confirmed) {
        setSummary(payload);
        setPreview(null);
        setConfirm(false);
      } else {
        setPreview(payload);
        setSummary(null);
        setConfirm(false);
      }
    } catch {
      setError(t("sheet.checkFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="import" aria-labelledby="import-heading" className="flex flex-col gap-3 border-t border-line pt-4">
      <h2 id="import-heading" className="text-xl font-semibold text-ink">
        {t("sheet.importTitle")}
      </h2>
      <p className="max-w-prose text-base text-pretty text-ink">{t("sheet.importLede")}</p>
      <label className={labelClass}>
        {t("sheet.dataType")}
        <select
          className={inputClass}
          value={kind}
          onChange={(event) => {
            const next = event.target.value;
            if (next === "roster" || next === "attendance" || next === "gradebook") {
              setKind(next);
              setPreview(null);
              setSummary(null);
              setError(null);
              setConfirm(false);
            }
          }}
        >
          <option value="attendance">{t("sheet.attendance")}</option>
          <option value="roster">{t("sheet.roster")}</option>
          <option value="gradebook">{t("sheet.gradebook")}</option>
        </select>
      </label>
      {kind === "gradebook" ? <p className="max-w-prose text-base text-ink">{GRADEBOOK_IMPORT_BLOCK}</p> : null}
      {kind === "roster" && rosterBlocked ? (
          <p className="max-w-prose text-base text-ink">{t("sheet.teacherRosterBlock")}</p>
      ) : null}
      {kind === "attendance" ? (
        offerings.length === 0 ? (
          <p className="text-base text-ink">{t("sheet.noImportSubject")}</p>
        ) : (
          <label className={labelClass}>
            {t("sheet.groupSubject")}
            <select className={inputClass} value={offering} onChange={(event) => setOffering(event.target.value)}>
              {offerings.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        )
      ) : null}
      {blocked ? null : (
        <>
          <p>
            <a className="text-base underline" href={`/api/spreadsheet/import/template?kind=${kind}`}>
              {t("sheet.template")}
            </a>
          </p>
          <label className={labelClass}>
            {t("sheet.csvFile")}
            <input
              className={inputClass}
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setPreview(null);
                setSummary(null);
                setConfirm(false);
              }}
            />
          </label>
          <button className={secondaryButtonClass} type="button" disabled={busy} onClick={() => void send("/api/spreadsheet/import/preview", false)}>
            {t("sheet.preview")}
          </button>
        </>
      )}
      {error ? (
        <p role="alert" className="text-base text-ink">
          {error}
        </p>
      ) : null}
      {preview ? (
        <div className="flex flex-col gap-3">
          <ImportResult view={preview} />
          {preview.counts.create > 0 ? (
            <>
              <label className="flex min-h-11 items-center gap-3 text-base text-ink">
                <input type="checkbox" checked={confirm} onChange={(event) => setConfirm(event.target.checked)} />
                {t("sheet.confirmSave", { count: preview.counts.create })}
              </label>
              <button
                className={buttonClass}
                type="button"
                disabled={busy || !confirm}
                onClick={() => void send("/api/spreadsheet/import/commit", true)}
              >
                {t("sheet.importConfirmed")}
              </button>
            </>
          ) : (
            <p className="text-base text-ink">{t("sheet.nothingNew")}</p>
          )}
        </div>
      ) : null}
      {summary ? <ImportResult view={summary} /> : null}
    </section>
  );
}
