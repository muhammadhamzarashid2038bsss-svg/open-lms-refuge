import type { AuditListRow } from "@/lib/data/handoff";
import { EmptyState } from "@/src/components/ui/empty-state";
import { buttonClass, labelClass } from "./ui";

const ACTIONS = ["VIEW", "CREATE", "UPDATE", "DEACTIVATE", "EXPORT", "RESOLVE_CONFLICT", "GENERATE_HANDOFF", "UPDATE_RISK_FLAG"];
const ENTITIES = ["GRADE_ENTRY", "PROGRESS_NOTE", "HANDOFF_REPORT", "RISK_FLAG", "EXPORT", "USER", "ATTENDANCE", "SUBMISSION", "SKILL_TAG"];

// Display words only. The option value stays the stored code so the existing
// filter still matches that code. An unknown code stays visible as stored.
const ACTION_LABELS: Record<string, string> = {
  VIEW: "Viewed",
  CREATE: "Created",
  UPDATE: "Updated",
  DEACTIVATE: "Switched off",
  EXPORT: "Exported",
  RESOLVE_CONFLICT: "Resolved a conflict",
  GENERATE_HANDOFF: "Prepared a handoff",
  UPDATE_RISK_FLAG: "Updated a check-in suggestion",
};

const ENTITY_LABELS: Record<string, string> = {
  GRADE_ENTRY: "Grade",
  PROGRESS_NOTE: "Progress note",
  HANDOFF_REPORT: "Handoff report",
  RISK_FLAG: "Check-in suggestion",
  EXPORT: "Export",
  USER: "Account",
  ATTENDANCE: "Attendance",
  SUBMISSION: "Homework file",
  SKILL_TAG: "Skill category",
  FUNDER_REQUIREMENT: "Funder requirement",
};

function auditLabel(code: string, labels: Record<string, string>): string {
  return labels[code] ?? code;
}

export function AuditLogView({
  rows,
  actors,
  truncated,
  query,
}: {
  rows: AuditListRow[];
  actors: { id: string; name: string }[];
  truncated: boolean;
  query: { action?: string; entityType?: string; actorId?: string; from?: string; to?: string };
}) {
  return (
    <div className="flex flex-col gap-4">
      <form className="flex flex-col gap-3" method="get">
        <label className={labelClass}>
          Action
          <select className="min-h-12 w-full max-w-full rounded-lg border-2 border-ink bg-page px-3 text-lg" name="action" defaultValue={query.action ?? ""}>
            <option value="">Any</option>
            {ACTIONS.map((action) => (
              <option key={action} value={action}>
                {auditLabel(action, ACTION_LABELS)}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Record type
          <select className="min-h-12 w-full max-w-full rounded-lg border-2 border-ink bg-page px-3 text-lg" name="entityType" defaultValue={query.entityType ?? ""}>
            <option value="">Any</option>
            {ENTITIES.map((entity) => (
              <option key={entity} value={entity}>
                {auditLabel(entity, ENTITY_LABELS)}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Actor
          <select className="min-h-12 w-full max-w-full rounded-lg border-2 border-ink bg-page px-3 text-lg" name="actorId" defaultValue={query.actorId ?? ""}>
            <option value="">Any</option>
            {actors.map((actor) => (
              <option key={actor.id} value={actor.id}>
                {actor.name}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          From (UTC date)
          <input className="min-h-12 w-full max-w-full rounded-lg border-2 border-ink bg-page px-3 text-lg" name="from" type="date" defaultValue={query.from ?? ""} />
        </label>
        <label className={labelClass}>
          To (UTC date)
          <input className="min-h-12 w-full max-w-full rounded-lg border-2 border-ink bg-page px-3 text-lg" name="to" type="date" defaultValue={query.to ?? ""} />
        </label>
        <button className={buttonClass} type="submit">
          Apply filters
        </button>
      </form>
      {truncated ? <p className="text-lg">Showing the latest 100 matching events.</p> : null}
      {rows.length === 0 ? <EmptyState title="No results">No matching events.</EmptyState> : null}
      <table className="hidden w-full table-fixed border-collapse text-left text-base md:table">
        <thead>
          <tr className="border-b border-ink/20">
            <th className="px-2 py-3">When</th>
            <th className="px-2 py-3">Action</th>
            <th className="px-2 py-3">Record</th>
            <th className="px-2 py-3">Actor</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-ink/10 align-top">
              <td className="break-words px-2 py-3">{row.atLabel}</td>
              <td className="break-words px-2 py-3">
                {auditLabel(row.action, ACTION_LABELS)} · {auditLabel(row.entityType, ENTITY_LABELS)}
              </td>
              <td className="break-all px-2 py-3">
                {row.entityId}
                {row.centerCode ? ` · ${row.centerCode}` : ""}
                {row.metadata.map((item) => (
                  <span key={`${row.id}-${item.key}`} className="block break-words">
                    {item.key}: {item.value}
                  </span>
                ))}
              </td>
              <td className="break-words px-2 py-3">{row.actorName}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="flex flex-col gap-3 md:hidden">
        {rows.map((row) => (
          <li key={row.id} className="min-w-0 rounded-xl border border-ink/15 p-3">
            <p className="break-words text-lg font-medium">
              {auditLabel(row.action, ACTION_LABELS)} · {auditLabel(row.entityType, ENTITY_LABELS)}
            </p>
            <p className="text-base">{row.atLabel}</p>
            <p className="break-words text-base">Actor: {row.actorName}</p>
            <p className="break-all text-base">Record: {row.entityId}</p>
            {row.centerCode ? <p className="break-words text-base">Center: {row.centerCode}</p> : null}
            {row.metadata.length > 0 ? (
              <ul className="mt-2 text-base">
                {row.metadata.map((item) => (
                  <li key={`${row.id}-${item.key}`} className="break-words">
                    {item.key}: {item.value}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
