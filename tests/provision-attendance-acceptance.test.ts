// These checks never open a database connection. This file imports the safety
// rules only. It does not import the provisioning script, so the roster is
// not created and the demo database is not contacted.
import { afterEach, describe, expect, it } from "vitest";
import {
  assertLiveDatabase,
  assertLocalDevelopmentUrl,
  assertNotProduction,
  databaseLogin,
  databaseName,
  type LiveDatabaseFacts,
} from "../scripts/provision-attendance-safety";

const PASSWORD = "synthetic-password-value";
const LOGIN = "demo.user";
const DATABASE = "open_lms_refuge";
const LOCAL_URL = `postgresql://${LOGIN}:${PASSWORD}@127.0.0.1:5432/${DATABASE}`;
const EMBEDDED_VERSION = "PostgreSQL 17.5 on wasm32-unknown-linux-gnu, compiled by emcc";

function localFacts(overrides: Partial<LiveDatabaseFacts> = {}): LiveDatabaseFacts {
  return {
    databaseName: DATABASE,
    serverPort: 5432,
    serverHost: "127.0.0.1",
    marker: null,
    sessionUser: LOGIN,
    serverVersion: null,
    dataDirectory: null,
    ...overrides,
  };
}

function acceptLive(overrides: Partial<LiveDatabaseFacts> = {}, login = LOGIN, database = DATABASE): void {
  assertLiveDatabase(localFacts(overrides), login, database);
}

function message(check: () => void): string {
  try {
    check();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return "";
}

describe("attendance acceptance provisioning safeguards", () => {
  const env = process.env as Record<string, string | undefined>;
  const previousNodeEnv = process.env.NODE_ENV;
  const previousVercel = process.env.VERCEL;

  afterEach(() => {
    if (previousNodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = previousNodeEnv;
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
  });

  it("keeps the local development URL allowlist", () => {
    expect(() => assertLocalDevelopmentUrl(LOCAL_URL)).not.toThrow();
    expect(() =>
      assertLocalDevelopmentUrl(`postgresql://${LOGIN}:${PASSWORD}@localhost:5432/open_lms_refuge`),
    ).not.toThrow();
    expect(() =>
      assertLocalDevelopmentUrl(`postgres://${LOGIN}:${PASSWORD}@127.0.0.1:5432/open_lms_refuge`),
    ).not.toThrow();

    const remote = message(() =>
      assertLocalDevelopmentUrl(`postgresql://${LOGIN}:${PASSWORD}@db.example.com:5432/open_lms_refuge`),
    );
    expect(remote).toBe("Stopped: DATABASE_URL in .env is not a local database.");
    expect(remote).not.toContain(PASSWORD);
    expect(remote).not.toContain("db.example.com");

    expect(() =>
      assertLocalDevelopmentUrl(`postgresql://${LOGIN}:${PASSWORD}@127.0.0.1:5433/open_lms_refuge`),
    ).toThrow("Stopped: DATABASE_URL in .env uses the isolated test database port.");
    expect(() =>
      assertLocalDevelopmentUrl(`postgresql://${LOGIN}:${PASSWORD}@127.0.0.1:5432/open_lms_refuge_test`),
    ).toThrow("Stopped: DATABASE_URL in .env points at the isolated test database.");
    expect(() =>
      assertLocalDevelopmentUrl(
        `postgresql://open_lms_refuge_test:${PASSWORD}@127.0.0.1:5432/open_lms_refuge`,
      ),
    ).toThrow("Stopped: DATABASE_URL in .env uses the isolated test database login.");
    expect(() => assertLocalDevelopmentUrl("mysql://demo.user:secret@127.0.0.1:5432/open_lms_refuge")).toThrow(
      "Stopped: DATABASE_URL in .env must use the postgresql protocol.",
    );
  });

  it("stops when the process is marked as production", () => {
    env.NODE_ENV = "production";
    delete process.env.VERCEL;
    expect(() => assertNotProduction()).toThrow("Stopped: this script does not run in production.");

    env.NODE_ENV = "development";
    process.env.VERCEL = "1";
    expect(() => assertNotProduction()).toThrow("Stopped: this script does not run in production.");
  });

  it("reads the decoded login and database name without revealing the URL", () => {
    expect(databaseLogin(LOCAL_URL)).toBe(LOGIN);
    expect(databaseLogin(`postgresql://demo%2Euser:${PASSWORD}@127.0.0.1:5432/open_lms_refuge`)).toBe(LOGIN);
    expect(databaseName(LOCAL_URL)).toBe(DATABASE);
    expect(databaseName(`postgresql://${LOGIN}:${PASSWORD}@127.0.0.1:5432/template%31`)).toBe("template1");
    const refused = message(() => databaseLogin("not a url"));
    expect(refused).toBe("Stopped: DATABASE_URL in .env is not a PostgreSQL URL.");
    expect(refused).not.toContain(PASSWORD);
    const badName = message(() => databaseName(`postgresql://${LOGIN}:${PASSWORD}@127.0.0.1:5432/%E0%A4%A`));
    expect(badName).toBe("Stopped: the connected database name could not be verified.");
    expect(badName).not.toContain(PASSWORD);
    expect(badName).not.toContain("postgresql://");
  });

  it("accepts a loopback server only when the live login and database name match", () => {
    expect(() => acceptLive()).not.toThrow();
    expect(() => acceptLive({ serverHost: "::1" })).not.toThrow();
    expect(() => acceptLive({ serverHost: "0:0:0:0:0:0:0:1" })).not.toThrow();
    expect(() => acceptLive({ serverHost: "127.0.0.2" })).not.toThrow();
    expect(() => acceptLive({ serverHost: "::ffff:127.0.0.1" })).not.toThrow();
  });

  it("accepts a missing server address only for the embedded local engine", () => {
    expect(() =>
      acceptLive({
        serverHost: null,
        serverPort: null,
        serverVersion: EMBEDDED_VERSION,
        dataDirectory: "/pglite/data",
      }),
    ).not.toThrow();
    expect(() =>
      acceptLive({
        serverHost: null,
        serverVersion: "PostgreSQL 17.5 on WASM32-unknown-linux-gnu",
        dataDirectory: "/pglite/data",
      }),
    ).not.toThrow();
  });

  it("stops when the live login does not match, without naming either role", () => {
    const refused = message(() => acceptLive({ sessionUser: "other-role" }));
    expect(refused).toBe("Stopped: the connected database login could not be verified.");
    expect(refused).not.toContain(LOGIN);
    expect(refused).not.toContain("other-role");
    expect(refused).not.toContain(PASSWORD);
    expect(refused).not.toContain("postgresql://");

    expect(() => acceptLive({ sessionUser: null })).toThrow(refused);
    expect(() => acceptLive({}, "")).toThrow(refused);
    expect(() => acceptLive({ sessionUser: "Demo.User" })).toThrow(refused);
    expect(() =>
      acceptLive({
        serverHost: null,
        sessionUser: "other-role",
        serverVersion: EMBEDDED_VERSION,
        dataDirectory: "/pglite/data",
      }),
    ).toThrow(refused);
  });

  it("stops when the live database name does not match, without naming either database", () => {
    const refused = message(() => acceptLive({ databaseName: "other_database" }));
    expect(refused).toBe("Stopped: the connected database name could not be verified.");
    expect(refused).not.toContain(DATABASE);
    expect(refused).not.toContain("other_database");
    expect(refused).not.toContain(PASSWORD);
    expect(() => acceptLive({}, LOGIN, "")).toThrow(refused);
    expect(() => acceptLive({ databaseName: "Open_Lms_Refuge" })).toThrow(refused);
  });

  it("stops when the server address is not loopback, even if the embedded engine matches", () => {
    const refused = "Stopped: the connected database address could not be verified.";
    const rejected = ["", "   ", "localhost", "10.0.0.1", "203.0.113.10", "0.0.0.0", "::", "::ffff:10.1.2.3"];
    for (const serverHost of rejected) {
      const result = message(() =>
        acceptLive({
          serverHost,
          serverVersion: EMBEDDED_VERSION,
          dataDirectory: "/pglite/data",
        }),
      );
      expect(result).toBe(refused);
      const visible = serverHost.trim();
      if (visible) expect(result).not.toContain(visible);
    }
  });

  it("stops when a missing server address has no embedded-engine proof", () => {
    const refused = "Stopped: the connected database address could not be verified.";
    expect(message(() => acceptLive({ serverHost: null }))).toBe(refused);
    expect(
      message(() => acceptLive({ serverHost: null, serverVersion: EMBEDDED_VERSION, dataDirectory: null })),
    ).toBe(refused);
    expect(
      message(() => acceptLive({ serverHost: null, serverVersion: null, dataDirectory: "/pglite/data" })),
    ).toBe(refused);
    expect(
      message(() =>
        acceptLive({
          serverHost: null,
          serverVersion: "PostgreSQL 17.5 on x86_64-pc-linux-gnu",
          dataDirectory: "/pglite/data",
        }),
      ),
    ).toBe(refused);
    expect(
      message(() =>
        acceptLive({
          serverHost: null,
          serverVersion: EMBEDDED_VERSION,
          dataDirectory: "/var/lib/postgresql/data",
        }),
      ),
    ).toBe(refused);
    expect(
      message(() =>
        acceptLive({
          serverHost: null,
          serverVersion: EMBEDDED_VERSION,
          dataDirectory: "/pglite/data/",
        }),
      ),
    ).toBe(refused);
  });

  it("keeps the live test-database and port stops", () => {
    expect(() => acceptLive({ databaseName: "open_lms_refuge_test" }, LOGIN, "open_lms_refuge_test")).toThrow(
      "Stopped: the connected database is the isolated test database.",
    );
    expect(() => acceptLive({ marker: "yes" })).toThrow(
      "Stopped: the connected database is the isolated test database.",
    );
    expect(() => acceptLive({ marker: "no" })).toThrow(
      "Stopped: the connected database is the isolated test database.",
    );
    expect(() =>
      acceptLive({
        serverHost: null,
        marker: "yes",
        serverVersion: EMBEDDED_VERSION,
        dataDirectory: "/pglite/data",
      }),
    ).toThrow("Stopped: the connected database is the isolated test database.");
    expect(() => acceptLive({ serverPort: 5433 })).toThrow(
      "Stopped: the connected database is on the isolated test port.",
    );
    expect(() => assertLiveDatabase(undefined, LOGIN, DATABASE)).toThrow("Stopped: the database did not answer.");
  });
});
