import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  GRADE_LOOKBACK_DAYS,
  GRADE_MINIMUM_SPAN_DAYS,
  RISK_DEMO_CLASSES,
  parseRiskConfig,
  previewLearner,
  recipesMatchBands,
} from "../prisma/risk-demo-plan";

describe("risk demo plan", () => {
  const config = parseRiskConfig(readFileSync(join(process.cwd(), "services/risk_engine/config.toml"), "utf8"));

  it("uses the published weights and the 40 / 70 levels", () => {
    expect(config).toMatchObject({
      weightAbsence: 0.5,
      weightMissing: 0.3,
      weightGrade: 0.2,
      watch: 40,
      high: 70,
      fullStreak: 5,
    });
    expect(recipesMatchBands(config)).toBeNull();
  });

  it("places one High, two Watch, and three below Watch, with a real grade trend", () => {
    const previews = RISK_DEMO_CLASSES.flatMap((recipe) =>
      recipe.learners.map((learner) => ({ learner, preview: previewLearner(recipe, learner, config) })),
    );
    expect(previews.filter((item) => item.preview.level === "High")).toHaveLength(1);
    expect(previews.filter((item) => item.preview.level === "Watch")).toHaveLength(2);
    expect(previews.filter((item) => item.preview.level === "Below Watch")).toHaveLength(3);
    for (const item of previews) {
      expect(item.preview.level).toBe(item.learner.intendedLevel);
      if (item.preview.level === "Below Watch") {
        expect(item.preview.score).toBeGreaterThanOrEqual(10);
        expect(item.preview.score).toBeLessThanOrEqual(30);
      }
    }
    const trending = previews.filter((item) => item.preview.gradeTrend);
    expect(trending.length).toBeGreaterThanOrEqual(1);
    for (const item of trending) {
      expect(item.preview.settledGrades).toBeGreaterThanOrEqual(6);
      expect(item.preview.spanDays).toBeGreaterThanOrEqual(GRADE_MINIMUM_SPAN_DAYS);
    }
    const high = previews.find((item) => item.learner.key === "high");
    expect(high?.preview.longestAbsenceRun).toBeGreaterThanOrEqual(6);
    expect(high?.preview.missing).toBeGreaterThanOrEqual(4);
    expect(high?.preview.score).toBeGreaterThanOrEqual(70);
    for (const recipe of RISK_DEMO_CLASSES) {
      for (const daysAgo of [...recipe.sessionDaysAgo, ...recipe.paperDaysAgo, ...recipe.digitalDaysAgo]) {
        expect(daysAgo).toBeGreaterThanOrEqual(1);
        expect(daysAgo).toBeLessThanOrEqual(GRADE_LOOKBACK_DAYS);
      }
    }
  });

  it("only inserts rows and does not store notes", () => {
    const script = readFileSync(join(process.cwd(), "prisma/seed-risk-demo.ts"), "utf8");
    expect(script).not.toContain("deleteMany");
    expect(script).not.toContain("updateMany");
    expect(script).not.toContain(".delete(");
    expect(script).not.toContain(".update({");
    expect(script).not.toContain(".upsert(");
    expect(script).not.toContain("wipeDemo");
    expect(script).not.toContain("FAMILY_CIRCUMSTANCES");
    expect(script).not.toContain("progressNote");
    expect(script).not.toContain('academicNote: "');
  });
});