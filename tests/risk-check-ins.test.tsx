// @vitest-environment happy-dom

import { act } from "react";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RiskCheckIns } from "@/components/risk-check-ins";
import type { SuggestionCard } from "@/lib/data/risk";

vi.mock("@/app/actions/risk", () => ({
  dismissRiskFlagAction: vi.fn(),
  markCheckInDoneAction: vi.fn(),
  runRiskAssessmentAction: vi.fn(),
  updateRiskThresholdsAction: vi.fn(),
}));

const card = (id: string, nickname: string): SuggestionCard => ({
  id,
  nickname,
  level: "WATCH",
  levelLabel: "Watch",
  scoreLabel: "40",
  reasons: ["Several classes were missed."],
  checkInSuggested: false,
  scoringDate: "2026-03-01",
  status: "OPEN",
  statusLabel: "Open",
  dismissLabel: null,
  note: null,
  actionable: true,
});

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

describe("check-in suggestion order", () => {
  it("shows suggestions before the run form and the Watch and High levels", async () => {
    await act(async () => {
      root.render(
        <RiskCheckIns
          watch={40}
          high={70}
          belowWatch={1}
          suggestions={[card("open-1", "Demo Learner 01")]}
          earlier={[card("old-1", "Demo Learner 02")]}
        />,
      );
    });
    const text = container.textContent ?? "";
    const suggestions = text.indexOf("Suggestions");
    const run = text.indexOf("Run risk assessment");
    const levels = text.indexOf("Watch and High levels");
    const earlier = text.indexOf("Earlier results");
    expect(suggestions).toBeGreaterThanOrEqual(0);
    expect(suggestions).toBeLessThan(run);
    expect(run).toBeLessThan(levels);
    expect(levels).toBeLessThan(earlier);
    expect(text).toContain("This is an early-support tool.");
    expect(text).toContain("scored below Watch");
    expect(text).toContain("Check-in done");
    expect(text).toContain("Dismiss");
    expect(text.indexOf("Check-in done")).toBeLessThan(run);
  });
});
