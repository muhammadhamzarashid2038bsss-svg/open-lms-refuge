// @vitest-environment happy-dom

import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SpreadsheetImport } from "@/components/spreadsheet-import";
import { ImportResult } from "@/components/spreadsheet-import-result";
import type { ImportPreview } from "@/lib/spreadsheet/import-plan";

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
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

function render(node: ReactNode) {
  act(() => {
    root.render(node);
  });
}

const preview: ImportPreview = {
  kind: "attendance",
  created: 0,
  rolledBack: false,
  message: null,
  counts: { create: 1, duplicate: 1, conflict: 1, invalid: 0, skip: 0 },
  rows: [
    { line: 2, outcome: "create", message: "Will save Present as a new mark. The earlier history is not edited.", learnerCode: "L-1", detail: "2026-03-02" },
    { line: 3, outcome: "duplicate", message: "This mark is already saved. It was not added again.", learnerCode: "L-2", detail: "2026-03-02" },
    { line: 4, outcome: "conflict", message: "A different mark is already saved. The earlier mark stays.", learnerCode: "L-3", detail: "2026-03-02" },
  ],
};

describe("import screen", () => {
  it("shows what will be saved and asks for confirmation", () => {
    render(<ImportResult view={preview} />);
    const text = container.textContent ?? "";
    expect(text).toContain("Will save 1");
    expect(text).toContain("L-1");
    expect(text).toContain("earlier history");
    expect(text).toContain("Already saved");
    expect(text).toContain("Needs a person");
    expect(container.querySelector("nav")).toBeNull();
  });

  it("tells a teacher that roster and gradebook imports are not theirs to run", () => {
    render(<SpreadsheetImport role="TEACHER" offerings={[{ id: "offering-1", label: "English — Morning" }]} />);
    const select = container.querySelector("select");
    expect(select).not.toBeNull();
    act(() => {
      const element = select as HTMLSelectElement;
      element.value = "gradebook";
      element.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(container.textContent).toContain("Gradebook import is not available");
    act(() => {
      const element = container.querySelector("select") as HTMLSelectElement;
      element.value = "roster";
      element.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(container.textContent).toContain("centre director can import a roster");
    expect(container.querySelector("input[type='file']")).toBeNull();
  });
});
