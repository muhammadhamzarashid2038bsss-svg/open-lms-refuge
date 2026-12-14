import { describe, expect, it } from "vitest";
import { latestScoringLabel, scoreNumber, suggestionBucket, suggestionSummary } from "@/lib/risk/suggestion-summary";

describe("suggestion summary", () => {
  it("reads the absence, missing-work, and grade phrases the scorer already stores", () => {
    const summary = suggestionSummary([
      "The longest recorded absence run weighs 6 on a scale where 5 consecutive unexcused absences equal 1.",
      "5 of 11 expected assignments have no work. This is not a prediction.",
      "Within the 8 weeks ending on the scoring date, the middle of the three earliest grades is 92 and the middle of the three latest grades is 50.",
    ]);
    expect(summary).toBe("Absence run 6. 5 of 11 files missing. Grades from 92 to 50");
  });

  it("leaves out a phrase that is not in the stored reasons", () => {
    expect(suggestionSummary(["There is not enough information for a score."])).toBe("");
  });

  it("puts a family-circumstances case that is not High or Watch in its own group", () => {
    expect(suggestionBucket({ level: "HIGH", checkInSuggested: true })).toBe("high");
    expect(suggestionBucket({ level: "NONE", checkInSuggested: true })).toBe("check-in");
    expect(suggestionBucket({ level: "NONE", checkInSuggested: false })).toBe("below");
    expect(suggestionBucket({ level: "INSUFFICIENT_DATA", checkInSuggested: false })).toBe("insufficient");
  });

  it("uses the newest readable scoring date", () => {
    expect(latestScoringLabel(["1 Mar 2026", "14 Dec 2026", "not a date"])).toBe("14 Dec 2026");
    expect(scoreNumber("83.6364")).toBe(83.6364);
    expect(scoreNumber("No score")).toBeNull();
  });
});
