// Rules for the one-time local roster script. This file never opens a
// connection and never reads .env. The URL-only test can import it without
// running the script that talks to PostgreSQL.
import { isIPv4 } from "node:net";

const TEST_DATABASE_NAME = "open_lms_refuge_test";
const TEST_ROLE = "open_lms_refuge_test";
const TEST_PORT = "5433";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export type LiveDatabaseFacts = {
  databaseName: string;
  serverPort: number | null;
  serverHost: string | null;
  marker: string | null;
  sessionUser: string | null;
  // version() text, which includes the compile target. The server_version
  // setting is only the number, so it cannot identify the embedded engine.
  serverVersion: string | null;
  dataDirectory: string | null;
};

// Prisma's local development server is PGlite: PostgreSQL compiled to
// WebAssembly. That engine has no TCP socket, so inet_server_addr() is NULL.
// The path is the engine's own data directory, not a folder on this computer.
const EMBEDDED_DATA_DIRECTORY = "/pglite/data";

function stop(message: string): never {
  throw new Error(`Stopped: ${message}`);
}

export function assertNotProduction(): void {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
    stop("this script does not run in production.");
  }
}

function parsedDatabaseUrl(connectionString: string): URL {
  try {
    return new URL(connectionString);
  } catch {
    stop("DATABASE_URL in .env is not a PostgreSQL URL.");
  }
}

// The URL class has already decoded the user once. Decode again so a value
// that is still percent-encoded is compared in the same form PostgreSQL uses
// for session_user. A bad escape stops the script without echoing the URL.
function decodedUserName(parsed: URL): string {
  try {
    return decodeURIComponent(parsed.username);
  } catch {
    stop("the connected database login could not be verified.");
  }
}

export function databaseLogin(connectionString: string): string {
  return decodedUserName(parsedDatabaseUrl(connectionString));
}

// The database name from the URL that will open the connection. A bad escape
// stops the script without echoing the URL. The comparison with
// current_database() stays exact, so a different name cannot pass.
export function databaseName(connectionString: string): string {
  const parsed = parsedDatabaseUrl(connectionString);
  try {
    return decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  } catch {
    stop("the connected database name could not be verified.");
  }
}

export function assertLocalDevelopmentUrl(connectionString: string): void {
  const parsed = parsedDatabaseUrl(connectionString);
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    stop("DATABASE_URL in .env must use the postgresql protocol.");
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (!LOCAL_HOSTS.has(host)) stop("DATABASE_URL in .env is not a local database.");
  if (parsed.port === TEST_PORT) stop("DATABASE_URL in .env uses the isolated test database port.");
  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, "")).toLowerCase();
  if (!databaseName || databaseName === TEST_DATABASE_NAME) {
    stop("DATABASE_URL in .env points at the isolated test database.");
  }
  if (decodedUserName(parsed).toLowerCase() === TEST_ROLE) {
    stop("DATABASE_URL in .env uses the isolated test database login.");
  }
}

// host(inet_server_addr()) is an IP address when PostgreSQL owns the TCP
// socket. Only a loopback address is accepted. A missing address is not
// handled here: the caller must prove the embedded engine instead.
function isVerifiedLoopbackAddress(serverHost: string): boolean {
  const address = serverHost.trim().toLowerCase();
  if (!address) return false;
  if (address === "::1" || address === "0:0:0:0:0:0:0:1") return true;
  if (isIPv4(address)) return address.startsWith("127.");
  const mapped = address.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  const mappedHost = mapped?.[1];
  if (mappedHost && isIPv4(mappedHost)) return mappedHost.startsWith("127.");
  return false;
}

// Both facts are required. A missing address alone is not local proof, and
// inet_client_addr() is not consulted because the embedded engine fills it
// with a placeholder that is not the proxy socket.
function isEmbeddedLocalEngine(server: LiveDatabaseFacts): boolean {
  const version = server.serverVersion?.toLowerCase() ?? "";
  return version.includes("wasm32") && server.dataDirectory === EMBEDDED_DATA_DIRECTORY;
}

// Any returned value counts as set. The test database sets this to yes.
// The local demo database leaves the setting unset, which arrives as NULL.
function markerIsSet(marker: string | null): boolean {
  return marker !== null;
}

export function assertLiveDatabase(
  server: LiveDatabaseFacts | undefined,
  expectedLogin: string,
  expectedDatabaseName: string,
): void {
  if (!server) stop("the database did not answer.");
  if (typeof server.databaseName !== "string" || server.databaseName.length === 0) {
    stop("the connected database name could not be verified.");
  }
  if (server.databaseName.toLowerCase() === TEST_DATABASE_NAME || markerIsSet(server.marker)) {
    stop("the connected database is the isolated test database.");
  }
  if (server.serverPort === Number(TEST_PORT)) stop("the connected database is on the isolated test port.");
  // current_database() must be the database named by the URL that opened
  // this connection. The names are not included in the error.
  if (!expectedDatabaseName || server.databaseName !== expectedDatabaseName) {
    stop("the connected database name could not be verified.");
  }
  // NULL inet_server_addr() is the embedded PGlite case. Any other value,
  // including a blank one, must be a loopback address. The engine fingerprint
  // cannot override a visible non-loopback address.
  if (server.serverHost === null) {
    if (!isEmbeddedLocalEngine(server)) {
      stop("the connected database address could not be verified.");
    }
  } else if (!isVerifiedLoopbackAddress(server.serverHost)) {
    stop("the connected database address could not be verified.");
  }
  // session_user is the role that logged in. An empty name, or a name that
  // is not exactly the decoded user from the URL that opened the connection,
  // stops the script. The names are not included in the error.
  if (!server.sessionUser || !expectedLogin || server.sessionUser !== expectedLogin) {
    stop("the connected database login could not be verified.");
  }
}
