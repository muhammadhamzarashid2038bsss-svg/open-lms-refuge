// @vitest-environment happy-dom

import { act } from "react";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AuditLogView } from "@/components/audit-log";
import type { AuditListRow } from "@/lib/data/handoff";

const rows: AuditListRow[] = [
  {
    id: "row-known",
    atLabel: "1 Mar 2026, 09:00",
    action: "UPDATE_RISK_FLAG",
    entityType: "PROGRESS_NOTE",
    entityId: "00000000-0000-4000-8000-000000000001",
    actorName: "Centre director",
    centerCode: null,
    metadata: [],
  },
  {
    id: "row-funder",
    atLabel: "2 Mar 2026, 09:00",
    action: "CREATE",
    entityType: "FUNDER_REQUIREMENT",
    entityId: "00000000-0000-4000-8000-000000000002",
    actorName: "Centre director",
    centerCode: null,
    metadata: [],
  },
  {
    id: "row-unknown",
    atLabel: "3 Mar 2026, 09:00",
    action: "FUTURE_ACTION",
    entityType: "FUTURE_RECORD",
    entityId: "00000000-0000-4000-8000-000000000003",
    actorName: "Centre director",
    centerCode: null,
    metadata: [],
  },
];

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

function options(name: string): { value: string; label: string }[] {
  const select = container.querySelector(`select[name='${name}']`);
  if (!(select instanceof HTMLSelectElement)) throw new Error(`missing ${name}`);
  return [...select.options].map((option) => ({ value: option.value, label: option.text }));
}

describe("audit log labels", () => {
  it("shows readable labels, keeps filter codes, and leaves unknown codes unchanged", async () => {
    await act(async () => {
      root.render(<AuditLogView rows={rows} actors={[]} truncated={false} query={{}} />);
    });
    const text = container.textContent ?? "";
    expect(text).toContain("Updated a check-in suggestion · Progress note");
    expect(text).toContain("Created · Funder requirement");
    expect(text).toContain("FUTURE_ACTION · FUTURE_RECORD");
    expect(text).not.toContain("UPDATE_RISK_FLAG · PROGRESS_NOTE");

    const actions = options("action");
    expect(actions).toContainEqual({ value: "VIEW", label: "Viewed" });
    expect(actions).toContainEqual({ value: "DEACTIVATE", label: "Switched off" });
    expect(actions).toContainEqual({ value: "GENERATE_HANDOFF", label: "Prepared a handoff" });
    expect(actions.map((option) => option.value)).not.toContain("FUNDER_REQUIREMENT");

    const entities = options("entityType");
    expect(entities).toContainEqual({ value: "PROGRESS_NOTE", label: "Progress note" });
    expect(entities).toContainEqual({ value: "SUBMISSION", label: "Homework file" });
    expect(entities).toContainEqual({ value: "SKILL_TAG", label: "Skill category" });
    expect(entities.map((option) => option.value)).not.toContain("FUNDER_REQUIREMENT");
    expect(entities.map((option) => option.label)).not.toContain("Funder requirement");
  });
});