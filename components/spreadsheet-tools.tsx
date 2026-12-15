"use client";

import { useT } from "@/components/i18n/locale-provider";
import { spreadsheetErrorKey } from "@/lib/i18n/spreadsheet-error";
import type { MessageKey } from "@/lib/i18n/messages-en";
import { buttonClass, inputClass, labelClass, secondaryButtonClass } from "./ui";

export type SpreadsheetChoice = {
  id: string;
  label: string;
};

const SECTIONS: {
  id: string;
  title: MessageKey;
  text: MessageKey;
  kind: string;
  dates: boolean;
}[] = [
  {
    id: "roster",
    title: "sheet.roster",
    kind: "roster",
    dates: false,
    text: "sheet.rosterText",
  },
  {
    id: "attendance",
    title: "sheet.attendance",
    kind: "attendance",
    dates: true,
    text: "sheet.attendanceText",
  },
  {
    id: "gradebook",
    title: "sheet.gradebook",
    kind: "gradebook",
    dates: false,
    text: "sheet.gradebookText",
  },
];

export function SpreadsheetTools({
  offerings,
  error,
}: {
  offerings: readonly SpreadsheetChoice[];
  error: string | null;
}) {
  const t = useT();
  const errorKey = spreadsheetErrorKey(error ?? undefined);
  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      {errorKey ? (
        <p role="alert" className="break-words text-base text-ink">
          {t(errorKey)}
        </p>
      ) : null}
      {SECTIONS.map((section) => (
        <section key={section.id} id={section.id} aria-labelledby={`${section.id}-heading`} className="flex flex-col gap-3 border-t border-line pt-4">
          <h2 id={`${section.id}-heading`} className="text-xl font-semibold text-ink">
            {t(section.title)}
          </h2>
          <p className="max-w-prose text-base text-pretty text-ink">{t(section.text)}</p>
          {offerings.length === 0 ? (
            <p className="text-base text-ink">{t("sheet.noExport")}</p>
          ) : (
            <form className="flex w-full min-w-0 flex-col gap-3" method="get">
              <input type="hidden" name="view" value="page" />
              <input type="hidden" name="section" value={section.id} />
              <label className={labelClass}>
                {t("sheet.groupSubject")}
                <select className={inputClass} name="offering" defaultValue={offerings[0]?.id} required>
                  {offerings.map((offering) => (
                    <option key={offering.id} value={offering.id}>
                      {offering.label}
                    </option>
                  ))}
                </select>
              </label>
              {section.dates ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className={labelClass}>
                    {t("sheet.from")}
                    <input className={inputClass} type="date" name="from" required />
                  </label>
                  <label className={labelClass}>
                    {t("sheet.to")}
                    <input className={inputClass} type="date" name="to" required />
                  </label>
                </div>
              ) : null}
              <div className="flex w-full flex-col gap-2 sm:flex-row">
                <button className={buttonClass} type="submit" formAction={`/api/spreadsheet/${section.kind}`}>
                  {t("sheet.downloadCsv")}
                </button>
                <button className={secondaryButtonClass} type="submit" formAction={`/spreadsheet/print/${section.kind}`}>
                  {t("sheet.print")}
                </button>
              </div>
            </form>
          )}
        </section>
      ))}
    </div>
  );
}
