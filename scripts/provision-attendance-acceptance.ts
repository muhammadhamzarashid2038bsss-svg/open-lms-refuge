// One-time local setup for the offline attendance acceptance roster.
// It adds 30 synthetic learners to the section that was already created.
// It does not create a class, does not write attendance, and does not
// change Morning Group, Afternoon Group, or Teacher Three's other assignments.
//
// Run later with: npx tsx scripts/provision-attendance-acceptance.ts
// Do not run it against the test database, a hosted database, or production.
//
// Cleanup, not run by this file: delete only learners ATT-01 through ATT-30
// and their enrollments on the section named "Attendance Acceptance Test".
// If those learners have no attendance yet, a normal delete is enough.
// Do not turn on the demo-reset switch, and do not reseed.

import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "dotenv";
import { isCurrentAssignment } from "../lib/auth/assignments";
import { hashSecret, isFourDigitPin } from "../lib/auth/password";
import {
  assertLiveDatabase,
  assertLocalDevelopmentUrl,
  assertNotProduction,
  databaseLogin,
  databaseName,
} from "./provision-attendance-safety";

const SECTION_NAME = "Attendance Acceptance Test";
const COURSE_CODE = "ENG-NUM";
const CENTRE_CODE = "DEMO";
const TEACHER_EMAIL = "teacher.three@demo.invalid";
const LEARNER_COUNT = 30;
const AGE_BAND = "AGE_12_14" as const;

function stop(message: string): never {
  throw new Error(`Stopped: ${message}`);
}

function learnerCode(index: number): string {
  return `ATT-${String(index).padStart(2, "0")}`;
}

function learnerName(index: number): string {
  return `Acceptance Learner ${String(index).padStart(2, "0")}`;
}

const learnerCodes = Array.from({ length: LEARNER_COUNT }, (_, index) => learnerCode(index + 1));

function loadDevelopmentDatabaseUrl(): { login: string; name: string } {
  assertNotProduction();
  let parsed: Record<string, string>;
  try {
    parsed = parse(readFileSync(resolve(process.cwd(), ".env")));
  } catch {
    stop("the local .env file could not be read.");
  }
  const url = parsed.DATABASE_URL?.trim() ?? "";
  if (!url) stop("DATABASE_URL is missing from .env.");
  assertLocalDevelopmentUrl(url);
  const login = databaseLogin(url);
  const name = databaseName(url);
  if (!login) stop("the connected database login could not be verified.");
  if (!name) stop("the connected database name could not be verified.");
  // Set this before importing the Prisma client. That client also reads .env,
  // and dotenv will not replace a value that is already set. An earlier test
  // command must not leave this process pointed at the test database.
  process.env.DATABASE_URL = url;
  return { login, name };
}

function enrolledToday(): Date {
  const now = new Date();
  // Noon UTC keeps the calendar date stable, matching the demo seed.
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12, 0, 0));
}

function syntheticPinHash(): string {
  const pin = randomInt(0, 10000).toString().padStart(4, "0");
  if (!isFourDigitPin(pin)) stop("a PIN could not be prepared.");
  return hashSecret(pin);
}

async function main(): Promise<void> {
  const identity = loadDevelopmentDatabaseUrl();
  const { prisma } = await import("../lib/db");
  try {
    const connected = await prisma.$queryRaw<
      Array<{
        database_name: string;
        server_port: number | null;
        server_host: string | null;
        marker: string | null;
        session_user: string | null;
        server_version: string | null;
        data_directory: string | null;
      }>
    >`
      SELECT current_database()::text AS database_name,
             inet_server_port()::int AS server_port,
             host(inet_server_addr()) AS server_host,
             current_setting('app.is_test_database', true) AS marker,
             session_user::text AS session_user,
             version() AS server_version,
             current_setting('data_directory') AS data_directory
    `;
    const server = connected[0];
    // The login and database name come from the URL just stored for this
    // connection. They are compared with the live session and then discarded.
    // version() is used because its text includes the compile target. The
    // server_version setting is only a number and cannot prove PGlite.
    assertLiveDatabase(
      server
        ? {
            databaseName: server.database_name,
            serverPort: server.server_port,
            serverHost: server.server_host,
            marker: server.marker,
            sessionUser: server.session_user,
            serverVersion: server.server_version,
            dataDirectory: server.data_directory,
          }
        : undefined,
      identity.login,
      identity.name,
    );

    const centres = await prisma.center.findMany({
      where: { code: CENTRE_CODE },
      select: { id: true },
    });
    if (centres.length !== 1) stop("the DEMO centre was not found exactly once.");
    const centre = centres[0];
    if (!centre) stop("the DEMO centre was not found exactly once.");

    const sections = await prisma.section.findMany({
      where: {
        name: SECTION_NAME,
        course: { code: COURSE_CODE, centerId: centre.id },
      },
      select: { id: true, name: true },
    });
    if (sections.length !== 1) stop("Attendance Acceptance Test was not found exactly once on ENG-NUM.");
    const section = sections[0];
    if (!section) stop("Attendance Acceptance Test was not found exactly once on ENG-NUM.");

    const teacher = await prisma.user.findUnique({
      where: { email: TEACHER_EMAIL },
      select: { id: true, active: true, role: true, centerId: true },
    });
    if (!teacher || !teacher.active || teacher.role !== "TEACHER" || teacher.centerId !== centre.id) {
      stop("Teacher Three is not an active teacher in the DEMO centre.");
    }
    const assignments = await prisma.sectionTeacher.findMany({
      where: { sectionId: section.id, teacherId: teacher.id },
      select: { startsOn: true, endsOn: true, accessClosed: true },
    });
    const openAssignments = assignments.filter((row) =>
      isCurrentAssignment(row.startsOn, row.endsOn, new Date(), row.accessClosed),
    );
    if (openAssignments.length !== 1) {
      stop("Teacher Three does not have exactly one current assignment on this section.");
    }

    const alreadyThere = await prisma.learnerProfile.count({
      where: { learnerCode: { in: learnerCodes } },
    });
    if (alreadyThere !== 0) stop("one of ATT-01 through ATT-30 already exists.");

    const enrolledOn = enrolledToday();
    const pinHashes = Array.from({ length: LEARNER_COUNT }, () => syntheticPinHash());

    const created = await prisma.$transaction(
      async (tx) => {
        const clash = await tx.learnerProfile.count({
          where: { learnerCode: { in: learnerCodes } },
        });
        if (clash !== 0) stop("one of ATT-01 through ATT-30 already exists.");

        let accounts = 0;
        let profiles = 0;
        let enrollments = 0;
        for (let index = 0; index < LEARNER_COUNT; index += 1) {
          const code = learnerCodes[index];
          const pinHash = pinHashes[index];
          if (!code || !pinHash) stop("a learner row could not be prepared.");
          const user = await tx.user.create({
            data: {
              centerId: centre.id,
              role: "STUDENT",
              email: null,
              passwordHash: null,
              displayName: null,
              active: true,
            },
            select: { id: true },
          });
          accounts += 1;
          const profile = await tx.learnerProfile.create({
            data: {
              userId: user.id,
              centerId: centre.id,
              learnerCode: code,
              displayName: learnerName(index + 1),
              ageBand: AGE_BAND,
              pinHash,
            },
            select: { id: true },
          });
          profiles += 1;
          await tx.enrollment.create({
            data: {
              sectionId: section.id,
              learnerId: profile.id,
              status: "ACTIVE",
              enrolledOn,
              withdrawnOn: null,
              completedOn: null,
            },
          });
          enrollments += 1;
        }

        const storedProfiles = await tx.learnerProfile.count({
          where: { centerId: centre.id, learnerCode: { in: learnerCodes } },
        });
        const storedEnrollments = await tx.enrollment.count({
          where: {
            sectionId: section.id,
            status: "ACTIVE",
            learner: { learnerCode: { in: learnerCodes } },
          },
        });
        if (accounts !== LEARNER_COUNT || profiles !== LEARNER_COUNT || enrollments !== LEARNER_COUNT) {
          stop("the new roster was not exactly 30 learners.");
        }
        if (storedProfiles !== LEARNER_COUNT || storedEnrollments !== LEARNER_COUNT) {
          stop("the new roster was not exactly 30 learners.");
        }
        return { accounts, profiles, enrollments };
      },
      { timeout: 20000 },
    );

    console.log(`Section: ${section.name}`);
    console.log(`Section ID: ${section.id}`);
    console.log(`Accounts created: ${created.accounts}`);
    console.log(`Profiles created: ${created.profiles}`);
    console.log(`Enrollments created: ${created.enrollments}`);
    console.log("Transaction committed.");
  } finally {
    await prisma.$disconnect();
  }
}

// The safety rules live in a separate file so a test can load them without
// loading this script. This guard is a second barrier: importing this file
// still must not connect. The script runs only when this path was the command
// that started the process.
const invokedDirectly = process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (invokedDirectly) {
  main().catch((error: unknown) => {
    const message = error instanceof Error && error.message.startsWith("Stopped:")
      ? error.message
      : "Provisioning stopped. Nothing was committed.";
    console.error(message);
    process.exitCode = 1;
  });
}
