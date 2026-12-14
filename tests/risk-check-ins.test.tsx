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
  reasons: ["The longest recorded absence run weighs 4 on a scale where 5 consecutive unexcused absences equal 1."],
  checkInSuggested: false,
  scoringDate: "1 Mar 2026",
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

function clickButton(label: string) {
  const button = [...container.querySelectorAll("button")].find((item) => item.textContent?.includes(label));
  expect(button).toBeTruthy();
  return button as HTMLButtonElement;
}

describe("check-in suggestion layout", () => {
  it("puts the title, banner, last run, and level settings in the toolbar", async () => {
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
    const title = text.indexOf("Check-in suggestions");
    const banner = text.indexOf("This is an early-support tool. A person decides what to do.");
    const lastRun = text.indexOf("Last run 1 Mar 2026");
    const run = text.indexOf("Run risk assessment");
    const levels = text.indexOf("Watch 40 · High 70");
    const learner = text.indexOf("Demo Learner 01");
    expect(title).toBeGreaterThanOrEqual(0);
    expect(title).toBeLessThan(banner);
    expect(banner).toBeLessThan(run);
    expect(lastRun).toBeLessThan(learner);
    expect(levels).toBeLessThan(learner);
    expect(text).toContain("Nothing happens automatically.");
    expect(text).toContain("It does not predict that a learner will leave, and it is not a diagnosis.");
    expect(text).toContain("It does not run by itself.");
    expect(text).toContain("An absence marked family circumstances does not raise the score.");
    expect(text).not.toContain("Check-in done");
    expect(text).toContain("Open");
    expect(text).toContain("Absence run 4");

    await act(async () => {
      clickButton("Change").click();
    });
    expect(container.textContent).toContain("The starting levels are Watch 40 and High 70.");
    expect(container.textContent).not.toContain("not listed as a Watch or High suggestion");

    await act(async () => {
      clickButton("Record follow-up").click();
    });
    const after = container.textContent ?? "";
    expect(after).toContain("Check-in done");
    expect(after).toContain("Dismiss");
    expect(after.indexOf("Run risk assessment")).toBeLessThan(after.indexOf("Check-in done"));
  });

  it("orders the groups, filters from a chip, and keeps cards collapsed", async () => {
    const high = {
      ...card("high", "Zed High"),
      level: "HIGH" as const,
      levelLabel: "High",
      scoreLabel: "83.6",
      scoringDate: "14 Dec 2026",
      reasons: [
        "The longest recorded absence run weighs 6 on a scale where 5 consecutive unexcused absences equal 1.",
        "5 of 11 expected assignments have no work.",
        "the middle of the three earliest grades is 92 and the middle of the three latest grades is 50.",
      ],
    };
    const watch = { ...card("watch", "Amy Watch"), level: "WATCH" as const, levelLabel: "Watch", scoreLabel: "55" };
    const checkIn = {
      ...card("check", "Bea Check"),
      level: "NONE" as const,
      levelLabel: "Below Watch",
      scoreLabel: "12",
      checkInSuggested: true,
      statusLabel: "Check-in suggested",
      actionable: true,
    };
    const below = {
      ...card("below", "Moe Below"),
      level: "NONE" as const,
      levelLabel: "Below Watch",
      scoreLabel: "22",
      actionable: false,
    };
    const missingA = {
      ...card("miss-a", "Bea Missing"),
      level: "INSUFFICIENT_DATA" as const,
      levelLabel: "Insufficient data",
      scoreLabel: "No score",
      actionable: false,
      reasons: ["There is not enough information for a score."],
    };
    const missingB = {
      ...card("miss-b", "Ann Missing"),
      level: "INSUFFICIENT_DATA" as const,
      levelLabel: "Insufficient data",
      scoreLabel: "No score",
      actionable: false,
    };
    await act(async () => {
      root.render(
        <RiskCheckIns
          watch={40}
          high={70}
          belowWatch={0}
          suggestions={[missingB, below, checkIn, watch, missingA, high]}
          earlier={[]}
        />,
      );
    });
    const before = container.textContent ?? "";
    expect(before.indexOf("Zed High")).toBeLessThan(before.indexOf("Amy Watch"));
    expect(before.indexOf("Amy Watch")).toBeLessThan(before.indexOf("Bea Check"));
    expect(before.indexOf("Bea Check")).toBeLessThan(before.indexOf("Moe Below"));
    expect(before.indexOf("Moe Below")).toBeLessThan(before.indexOf("2 learners don't have enough records yet"));
    expect(before).not.toContain("Ann Missing");
    expect(before).not.toContain("Bea Missing");
    expect(before).toContain("Absence run 6. 5 of 11 files missing. Grades from 92 to 50");
    expect(before).not.toContain("This is not a prediction.");
    expect(container.querySelector("[aria-label='Score 83.6 of 100. Watch is 40. High is 70.']")).toBeTruthy();
    const why = [...container.querySelectorAll("button")].find((button) => button.textContent === "Why this suggestion?");
    expect(why?.getAttribute("aria-expanded")).toBe("false");
    expect(why?.className).toContain("focus-visible:outline");
    const highChip = [...container.querySelectorAll("button")].find((button) => button.textContent?.startsWith("High"));
    expect(highChip?.className).toContain("bg-blush-fill");
    expect(highChip?.className).not.toMatch(/butter|peach|amber|yellow|orange|gold/);

    await act(async () => {
      clickButton("Watch").click();
    });
    const filtered = container.textContent ?? "";
    expect(filtered).toContain("Amy Watch");
    expect(filtered).not.toContain("Zed High");
    expect(filtered).not.toContain("Moe Below");

    await act(async () => {
      clickButton("Not enough data").click();
    });
    expect(container.textContent).toContain("2 learners don't have enough records yet");
    expect(container.textContent).not.toContain("Amy Watch");

    const show = clickButton("Show");
    await act(async () => {
      show.click();
    });
    const after = container.textContent ?? "";
    expect(after.indexOf("Ann Missing")).toBeLessThan(after.indexOf("Bea Missing"));
    expect(after.match(/needs at least 3 records/g)).toHaveLength(2);
    expect(after.match(/There is not enough information for a score/g)).toHaveLength(1);
    expect(after).toContain("This is not a Watch or High result.");
  });
});
