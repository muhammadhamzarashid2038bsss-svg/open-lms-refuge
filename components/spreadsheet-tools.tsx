import { buttonClass, inputClass, labelClass, secondaryButtonClass } from "./ui";

export type SpreadsheetChoice = {
  id: string;
  label: string;
};

const SECTIONS = [
  {
    id: "roster",
    title: "Learner roster",
    kind: "roster",
    dates: false,
    text: "Every enrolment in the group you choose. The file has the learner code, display name, group, enrolment status, and this subject.",
  },
  {
    id: "attendance",
    title: "Attendance records",
    kind: "attendance",
    dates: true,
    text: "One subject and a date range. The file uses the latest mark for each learner. Absence reasons and comments are left out.",
  },
  {
    id: "gradebook",
    title: "Gradebook",
    kind: "gradebook",
    dates: false,
    text: "Marks for one subject. An empty mark is shown as ungraded. Academic comments are left out.",
  },
] as const;

export function SpreadsheetTools({
  offerings,
  error,
}: {
  offerings: readonly SpreadsheetChoice[];
  error: string | null;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      {error ? (
        <p role="alert" className="break-words text-base text-ink">
          {error}
        </p>
      ) : null}
      {SECTIONS.map((section) => (
        <section key={section.id} id={section.id} aria-labelledby={`${section.id}-heading`} className="flex flex-col gap-3 border-t border-line pt-4">
          <h2 id={`${section.id}-heading`} className="text-xl font-semibold text-ink">
            {section.title}
          </h2>
          <p className="max-w-prose text-base text-pretty text-ink">{section.text}</p>
          {offerings.length === 0 ? (
            <p className="text-base text-ink">There is no group you can export.</p>
          ) : (
            <form className="flex w-full min-w-0 flex-col gap-3" method="get">
              <input type="hidden" name="view" value="page" />
              <input type="hidden" name="section" value={section.id} />
              <label className={labelClass}>
                Group and subject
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
                    From
                    <input className={inputClass} type="date" name="from" required />
                  </label>
                  <label className={labelClass}>
                    To
                    <input className={inputClass} type="date" name="to" required />
                  </label>
                </div>
              ) : null}
              <div className="flex w-full flex-col gap-2 sm:flex-row">
                <button className={buttonClass} type="submit" formAction={`/api/spreadsheet/${section.kind}`}>
                  Download CSV
                </button>
                <button className={secondaryButtonClass} type="submit" formAction={`/spreadsheet/print/${section.kind}`}>
                  Open print report
                </button>
              </div>
            </form>
          )}
        </section>
      ))}
    </div>
  );
}

export function spreadsheetPageError(code: string | undefined): string | null {
  switch (code) {
    case "denied":
      return "You cannot export that subject.";
    case "dates":
      return "Check the start date and the end date.";
    case "range":
      return "Choose a date range of one year or less.";
    case "missing":
      return "That subject was not found.";
    case "failed":
      return "The spreadsheet could not be created. Nothing was downloaded.";
    default:
      return null;
  }
}
