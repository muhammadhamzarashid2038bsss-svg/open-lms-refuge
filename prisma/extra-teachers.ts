// Synthetic accounts only. These six teachers are not part of prisma/seed.ts.
// That file deletes and rebuilds the DEMO centre. This list is inserted by
// prisma/seed-extra-teachers.ts, which only adds missing rows.
//
// Each teacher has a separate course, class, and learners. A shared course
// would show the same materials, and a shared class would show the same
// learners. Staff password and learner PIN match the original demo accounts.

export const EXTRA_CENTER_CODE = "DEMO";
export const EXTRA_TEACHER_PASSWORD = "demo-password";
export const EXTRA_LEARNER_PIN = "1234";

// Same calendar day the original demo sections use, so the assignment is
// already open on the day the rest of the demo data is.
export const EXTRA_ENROLLED_ON = new Date(Date.UTC(2026, 8, 1, 12, 0, 0));

const AGE_BANDS = [
  "UNDER_6",
  "AGE_6_8",
  "AGE_9_11",
  "AGE_12_14",
  "AGE_15_17",
  "AGE_18_24",
  "AGE_25_PLUS",
] as const;

export type ExtraAgeBand = (typeof AGE_BANDS)[number];

export type ExtraLearnerPlan = {
  userId: string;
  profileId: string;
  enrollmentId: string;
  learnerCode: string;
  displayName: string;
  ageBand: ExtraAgeBand;
};

export type ExtraTeacherPlan = {
  userId: string;
  email: string;
  displayName: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  sectionId: string;
  sectionName: string;
  sectionTeacherId: string;
  offeringId: string;
  auditId: string;
  learners: ExtraLearnerPlan[];
};

// Fourth UUID group is 8001. prisma/seed.ts uses 8000, so these ids cannot
// collide with the original demo rows even when the last group matches.
function extraUid(n: number): string {
  return `00000000-0000-4000-8001-${n.toString(16).padStart(12, "0")}`;
}

const NAMES = ["four", "five", "six", "seven", "eight", "nine"] as const;

function titleCase(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export const EXTRA_TEACHERS: ExtraTeacherPlan[] = NAMES.map((word, teacherIndex) => {
  const number = teacherIndex + 4;
  const label = titleCase(word);
  return {
    userId: extraUid(400 + teacherIndex),
    email: `teacher.${word}@demo.invalid`,
    displayName: `Demo Teacher ${label}`,
    courseId: extraUid(410 + teacherIndex),
    courseCode: `TCH-${String(number).padStart(2, "0")}`,
    courseTitle: `Demo Class for Teacher ${label}`,
    sectionId: extraUid(420 + teacherIndex),
    sectionName: `Teacher ${label} Group`,
    sectionTeacherId: extraUid(430 + teacherIndex),
    offeringId: extraUid(450 + teacherIndex),
    auditId: extraUid(440 + teacherIndex),
    learners: [0, 1, 2].map((learnerIndex) => {
      const codeNumber = number * 100 + learnerIndex + 1;
      const learnerCode = `LNR-${String(codeNumber).padStart(4, "0")}`;
      return {
        userId: extraUid(500 + teacherIndex * 10 + learnerIndex),
        profileId: extraUid(600 + teacherIndex * 10 + learnerIndex),
        enrollmentId: extraUid(700 + teacherIndex * 10 + learnerIndex),
        learnerCode,
        displayName: `Demo Learner ${learnerCode.slice(4)}`,
        ageBand: AGE_BANDS[(teacherIndex * 3 + learnerIndex) % AGE_BANDS.length],
      };
    }),
  };
});
