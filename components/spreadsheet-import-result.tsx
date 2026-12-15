import type { ImportPreview } from "@/lib/spreadsheet/import-plan";

const OUTCOME = {
  create: "Will save",
  duplicate: "Already saved",
  conflict: "Needs a person",
  invalid: "Cannot import",
  skip: "Left out",
} as const;

export function ImportResult({ view }: { view: ImportPreview }) {
  return (
    <div className="flex flex-col gap-3">
      {view.message ? (
        <p role="alert" className="text-base text-ink">
          {view.message}
        </p>
      ) : null}
      <p className="text-base text-ink">
        {view.rolledBack
          ? "Nothing was saved."
          : view.created > 0
            ? `Saved ${view.created}. Already saved ${view.counts.duplicate}. Left for a person ${view.counts.conflict}. Cannot import ${view.counts.invalid}.`
            : `Will save ${view.counts.create}. Already saved ${view.counts.duplicate}. Left for a person ${view.counts.conflict}. Cannot import ${view.counts.invalid}. Left out ${view.counts.skip}.`}
      </p>
      <div className="max-w-full overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr>
              <th className="border-b border-line px-2 py-2">Row</th>
              <th className="border-b border-line px-2 py-2">Result</th>
              <th className="border-b border-line px-2 py-2">Learner code</th>
              <th className="border-b border-line px-2 py-2">What happens</th>
            </tr>
          </thead>
          <tbody>
            {view.rows.map((item) => (
              <tr key={`${item.line}-${item.outcome}`}>
                <td className="border-b border-line px-2 py-2">{item.line}</td>
                <td className="border-b border-line px-2 py-2">{OUTCOME[item.outcome]}</td>
                <td className="border-b border-line px-2 py-2">{item.learnerCode}</td>
                <td className="border-b border-line px-2 py-2">{item.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
