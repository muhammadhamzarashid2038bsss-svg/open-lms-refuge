// Shapes the Check-in suggestions demo. Numbers follow services/risk_engine:
// config.toml holds the weights, Watch, High, and the absence streak length.
// scoring.py holds the rest: 8-week grade window, 6 settled grades, 28-day
// span, and a decline divided by 10. An indicator that cannot be calculated
// adds no points. The other weights are not handed to the remaining indicators.
//
// These rows are attendance, assignments, and grades only. No notes, no
// family-circumstances marks, and no private details.

export const GRADE_LOOKBACK_DAYS = 56;
export const GRADE_MINIMUM_SPAN_DAYS = 28;
export const GRADE_MINIMUM_COUNT = 6;
export const GRADE_DECLINE_DIVISOR = 10;
export const TITLE_PREFIX = "Risk demo ";

export type RiskConfig = {
  weightAbsence: number;
  weightMissing: number;
  weightGrade: number;
  watch: number;
  high: number;
  fullStreak: number;
};

export type MarkName = "PRESENT" | "ABSENT";

export type RiskDemoLevel = "High" | "Watch" | "Below Watch";

export type LearnerRecipe = {
  key: string;
  intendedLevel: RiskDemoLevel;
  attendance: MarkName[];
  paperPoints: (number | null)[];
};

export type ClassRecipe = {
  key: string;
  sessionDaysAgo: number[];
  paperDaysAgo: number[];
  digitalDaysAgo: number[];
  learners: LearnerRecipe[];
};

// Two classes that currently have no meetings or assignments. Each class has
// three learners, so the shared meetings and assignments stay inside that
// class. Paper marks create the grade trend. Digital tasks with no file are
// the past-due work. A paper mark with no grade is left out of both counts.
export const RISK_DEMO_CLASSES: ClassRecipe[] = [
  {
    key: "spread-a",
    sessionDaysAgo: [6, 5, 4, 3, 2, 1],
    paperDaysAgo: [50, 43, 36, 28, 16, 4],
    digitalDaysAgo: [21, 19, 15, 12, 9],
    learners: [
      {
        key: "high",
        intendedLevel: "High",
        attendance: ["ABSENT", "ABSENT", "ABSENT", "ABSENT", "ABSENT", "ABSENT"],
        paperPoints: [92, 90, 88, 60, 55, 50],
      },
      {
        key: "watch-trend",
        intendedLevel: "Watch",
        attendance: ["PRESENT", "ABSENT", "ABSENT", "ABSENT", "ABSENT", "PRESENT"],
        paperPoints: [80, 78, 76, 74, 72, 70],
      },
      {
        key: "below-steady",
        intendedLevel: "Below Watch",
        attendance: ["PRESENT", "PRESENT", "ABSENT", "PRESENT", "PRESENT", "PRESENT"],
        paperPoints: [70, 72, 74, 76, null, null],
      },
    ],
  },
  {
    key: "spread-b",
    sessionDaysAgo: [5, 4, 3, 2, 1],
    paperDaysAgo: [48, 40, 33, 24, 14, 5],
    digitalDaysAgo: [17, 10],
    learners: [
      {
        key: "watch-plain",
        intendedLevel: "Watch",
        attendance: ["ABSENT", "ABSENT", "ABSENT", "ABSENT", "PRESENT"],
        paperPoints: [75, 70, null, null, null, null],
      },
      {
        key: "below-two",
        intendedLevel: "Below Watch",
        attendance: ["PRESENT", "ABSENT", "PRESENT", "PRESENT", "PRESENT"],
        paperPoints: [70, 72, 74, null, null, null],
      },
      {
        key: "below-three",
        intendedLevel: "Below Watch",
        attendance: ["PRESENT", "PRESENT", "ABSENT", "PRESENT", "PRESENT"],
        paperPoints: [68, 70, null, null, null, null],
      },
    ],
  },
];

export type ScorePreview = {
  score: number;
  level: RiskDemoLevel;
  gradeTrend: boolean;
  spanDays: number | null;
  settledGrades: number;
  longestAbsenceRun: number;
  missing: number;
  expected: number;
};

export function parseRiskConfig(toml: string): RiskConfig {
  return {
    weightAbsence: readToml(toml, "weights", "absence"),
    weightMissing: readToml(toml, "weights", "missing_assignments"),
    weightGrade: readToml(toml, "weights", "grade_trend"),
    watch: readToml(toml, "thresholds", "watch"),
    high: readToml(toml, "thresholds", "high"),
    fullStreak: readToml(toml, "absence", "full_streak"),
  };
}

export function earliestDaysAgo(recipes: ClassRecipe[] = RISK_DEMO_CLASSES): number {
  const days = recipes.flatMap((recipe) => [
    ...recipe.sessionDaysAgo,
    ...recipe.paperDaysAgo,
    ...recipe.digitalDaysAgo,
  ]);
  return Math.max(...days);
}

export function previewLearner(recipe: ClassRecipe, learner: LearnerRecipe, config: RiskConfig): ScorePreview {
  if (learner.attendance.length !== recipe.sessionDaysAgo.length) {
    throw new Error(`${learner.key} attendance does not match the class meetings.`);
  }
  if (learner.paperPoints.length !== recipe.paperDaysAgo.length) {
    throw new Error(`${learner.key} grades do not match the paper assignments.`);
  }
  const longestAbsenceRun = longestRun(learner.attendance);
  const absence = Math.min(1, longestAbsenceRun / config.fullStreak);
  const settled = settledGrades(recipe, learner);
  const expected = settled.length + recipe.digitalDaysAgo.length;
  const missing = recipe.digitalDaysAgo.length;
  const missingValue = expected === 0 ? null : Math.min(1, missing / expected);
  const spanDays = spanOf(settled.map((grade) => grade.daysAgo));
  const gradeTrend =
    settled.length >= GRADE_MINIMUM_COUNT &&
    spanDays !== null &&
    spanDays >= GRADE_MINIMUM_SPAN_DAYS &&
    settled.every((grade) => grade.daysAgo >= 1 && grade.daysAgo <= GRADE_LOOKBACK_DAYS);
  let gradeValue = 0;
  if (gradeTrend) {
    const ordered = [...settled].sort((a, b) => b.daysAgo - a.daysAgo || a.points - b.points);
    const early = median(ordered.slice(0, 3).map((grade) => grade.points));
    const recent = median(ordered.slice(-3).map((grade) => grade.points));
    gradeValue = Math.min(1, Math.max(0, early - recent) / GRADE_DECLINE_DIVISOR);
  }
  const score = quantize(
    (config.weightAbsence * absence +
      config.weightMissing * (missingValue ?? 0) +
      config.weightGrade * (gradeTrend ? gradeValue : 0)) *
      100,
  );
  const level: RiskDemoLevel = score >= config.high ? "High" : score >= config.watch ? "Watch" : "Below Watch";
  return {
    score,
    level,
    gradeTrend,
    spanDays,
    settledGrades: settled.length,
    longestAbsenceRun,
    missing,
    expected,
  };
}

export function recipesMatchBands(config: RiskConfig, recipes: ClassRecipe[] = RISK_DEMO_CLASSES): string | null {
  for (const recipe of recipes) {
    for (const learner of recipe.learners) {
      const preview = previewLearner(recipe, learner, config);
      if (preview.level !== learner.intendedLevel) {
        return `${learner.key} would score ${preview.score} (${preview.level}), not ${learner.intendedLevel}.`;
      }
      if (learner.intendedLevel === "Below Watch" && (preview.score < 10 || preview.score > 30)) {
        return `${learner.key} scores ${preview.score}, outside 10 to 30.`;
      }
    }
  }
  const graded = recipes.flatMap((recipe) =>
    recipe.learners.map((learner) => previewLearner(recipe, learner, config)),
  );
  if (!graded.some((preview) => preview.gradeTrend && preview.settledGrades >= 6 && (preview.spanDays ?? 0) >= 28)) {
    return "No learner has 6 settled grades spanning 28 days.";
  }
  return null;
}

function settledGrades(recipe: ClassRecipe, learner: LearnerRecipe): { daysAgo: number; points: number }[] {
  const grades: { daysAgo: number; points: number }[] = [];
  learner.paperPoints.forEach((points, index) => {
    const daysAgo = recipe.paperDaysAgo[index];
    if (points !== null && daysAgo !== undefined) grades.push({ daysAgo, points });
  });
  return grades;
}

function longestRun(marks: MarkName[]): number {
  let run = 0;
  let longest = 0;
  for (const mark of marks) {
    if (mark === "ABSENT") {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 0;
    }
  }
  return longest;
}

function spanOf(daysAgo: number[]): number | null {
  if (daysAgo.length < 2) return daysAgo.length === 0 ? null : 0;
  return Math.max(...daysAgo) - Math.min(...daysAgo);
}

function median(values: number[]): number {
  const ordered = [...values].sort((a, b) => a - b);
  return ordered[1] ?? 0;
}

function quantize(value: number): number {
  const scaled = value * 10000;
  const rounded = scaled >= 0 ? Math.floor(scaled + 0.5) : Math.ceil(scaled - 0.5);
  return rounded / 10000;
}

function readToml(toml: string, section: string, key: string): number {
  const block = new RegExp(`\\[${section}\\]([\\s\\S]*?)(\\n\\[|$)`).exec(toml);
  if (!block?.[1]) throw new Error(`Risk config is missing [${section}].`);
  const line = new RegExp(`^${key}\\s*=\\s*([0-9]+(?:\\.[0-9]+)?)\\s*$`, "m").exec(block[1]);
  if (!line?.[1]) throw new Error(`Risk config is missing ${section}.${key}.`);
  const value = Number(line[1]);
  if (!Number.isFinite(value)) throw new Error(`Risk config ${section}.${key} is not a number.`);
  return value;
}
