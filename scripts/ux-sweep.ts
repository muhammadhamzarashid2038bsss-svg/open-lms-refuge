// Visits the screens listed in UX_AUDIT.md and saves a picture of each one.
// It signs in once per role, then only opens addresses. It does not submit
// any other form, and it does not click a control that would save or delete.
//
// Opening a conflict, a progress note, a handoff report, a gradebook, or a
// performance page lets the app record that the page was opened. The print
// address is not opened: loading it records a print request.
// /session/clear is not opened: it ends the sign-in, so the rest of the sweep
// would be signed out.
//
// Credentials come from the environment. Nothing here is a password.
//   SWEEP_BASE_URL            default http://localhost:3000
//   SWEEP_ADMIN_EMAIL         SWEEP_ADMIN_PASSWORD
//   SWEEP_DIRECTOR_EMAIL      SWEEP_DIRECTOR_PASSWORD
//   SWEEP_TEACHER_EMAIL       SWEEP_TEACHER_PASSWORD
//   SWEEP_LEARNER_CODE        SWEEP_LEARNER_PIN
//   SWEEP_LEARNER_CENTER      optional, default DEMO

import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { THEME_STORAGE_KEY } from "../lib/theme";

const BASE = (process.env.SWEEP_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const OUT = path.join(process.cwd(), "ux-screenshots");

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1366, height: 768 },
] as const;

type Target = {
  slug: string;
  path?: string;
  resolve?: (page: Page, opened: Map<string, string>) => Promise<string | null>;
};

type Overflow = {
  role: string;
  slug: string;
  path: string;
  scrollWidth: number;
  innerWidth: number;
};

const overflows: Overflow[] = [];
const skipped: string[] = [];
const captured: { role: string; slug: string }[] = [];

const ATTENDANCE = /^\/sections\/[^/]+\/sessions\/[^/]+\/attendance$/;
const TIMETABLE = /^\/sections\/[^/]+\/timetable$/;

function abs(href: string): string {
  if (href.startsWith("http://") || href.startsWith("https://")) return href;
  return `${BASE}${href.startsWith("/") ? href : `/${href}`}`;
}

async function settle(page: Page): Promise<void> {
  const checking = page.getByText("Checking this phone", { exact: false });
  if ((await checking.count()) > 0) {
    await checking.first().waitFor({ state: "hidden", timeout: 20_000 }).catch(() => undefined);
  }
  await page.locator("h1").first().waitFor({ state: "visible", timeout: 8_000 }).catch(() => undefined);
}

function pathOnly(href: string): string {
  const bare = href.split("#")[0]?.split("?")[0] ?? "";
  if (bare.startsWith("http://") || bare.startsWith("https://")) {
    try {
      return new URL(bare).pathname;
    } catch {
      return "";
    }
  }
  return bare.startsWith("/") ? bare : "";
}

async function firstHref(page: Page, pattern: RegExp): Promise<string | null> {
  const hrefs = await page.locator("a[href]").evaluateAll((links) =>
    links.map((link) => link.getAttribute("href") ?? ""),
  );
  for (const href of hrefs) {
    const bare = pathOnly(href);
    if (pattern.test(bare)) return bare;
  }
  return null;
}

async function readList(page: Page, listPath: string, pattern: RegExp): Promise<string | null> {
  await page.goto(abs(listPath), { waitUntil: "domcontentloaded" });
  await settle(page);
  return firstHref(page, pattern);
}

async function linkByText(page: Page, label: RegExp): Promise<string | null> {
  const hrefs = await page.locator("a[href]").evaluateAll((links) =>
    links.map((link) => ({
      href: link.getAttribute("href") ?? "",
      text: (link.textContent ?? "").replace(/\s+/g, " ").trim(),
    })),
  );
  const match = hrefs.find((item) => label.test(item.text));
  if (!match) return null;
  try {
    const url = new URL(match.href, "http://local");
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

// The open timetable may be a week with no class. Previous week is only a
// link, so following it does not save or delete anything. Stop at the first
// "Take attendance" address.
async function firstAttendance(page: Page, timetablePath: string): Promise<string | null> {
  let href = timetablePath;
  const seen = new Set<string>();
  for (let step = 0; step < 24; step += 1) {
    if (seen.has(href)) return null;
    seen.add(href);
    await page.goto(abs(href), { waitUntil: "domcontentloaded" });
    await settle(page);
    await page.getByText(/Take attendance|No class|Week of/).first().waitFor({ timeout: 15_000 }).catch(() => undefined);
    const session = await firstHref(page, ATTENDANCE);
    if (session) return session;
    const previous = await linkByText(page, /^Previous week$/);
    if (!previous) return null;
    href = previous;
  }
  return null;
}

async function shoot(page: Page, role: string, slug: string, href: string, theme: "light" | "dark"): Promise<void> {
  const dir = theme === "dark" ? path.join(OUT, role, "dark") : path.join(OUT, role);
  mkdirSync(dir, { recursive: true });
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto(abs(href), { waitUntil: "domcontentloaded" });
    await settle(page);
    const landed = new URL(page.url()).pathname.replace(/\/$/, "") || "/";
    const asked = href.replace(/\/$/, "") || "/";
    if (landed !== asked) {
      console.log(`${role} ${slug}: asked for ${asked}, landed on ${landed}`);
    }
    await page.screenshot({
      path: path.join(dir, `${slug}-${viewport.width}.png`),
      fullPage: true,
    });
    if (theme === "light" && !captured.some((item) => item.role === role && item.slug === slug)) {
      captured.push({ role, slug });
    }
    if (viewport.width === 375) {
      const box = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      if (box.scrollWidth > box.innerWidth) {
        overflows.push({
          role: theme === "dark" ? `${role}/dark` : role,
          slug,
          path: landed,
          scrollWidth: box.scrollWidth,
          innerWidth: box.innerWidth,
        });
        console.log(`overflow  ${role}  ${slug}  ${box.scrollWidth}px > ${box.innerWidth}px`);
      }
    }
  }
}

async function visit(page: Page, role: string, targets: Target[], theme: "light" | "dark"): Promise<void> {
  const opened = new Map<string, string>();
  for (const target of targets) {
    const href = target.path ?? (await target.resolve?.(page, opened)) ?? null;
    if (!href) {
      const line = `${role} ${target.slug}: no first item, skipped`;
      skipped.push(line);
      console.log(line);
      continue;
    }
    opened.set(target.slug, href);
    console.log(`${role}  ${target.slug}  ${href}`);
    await shoot(page, role, target.slug, href, theme);
  }
}

async function signInStaff(page: Page, email: string, password: string): Promise<void> {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(abs("/sign-in/staff"), { waitUntil: "domcontentloaded" });
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), { timeout: 20_000 }).catch(async () => {
    const message = await page.locator("[role='alert']").innerText().catch(() => "Staff sign-in did not finish.");
    throw new Error(message);
  });
  await settle(page);
  if (new URL(page.url()).pathname.startsWith("/device-release")) {
    throw new Error("This phone is locked, so the sweep did not continue.");
  }
}

async function signInLearner(page: Page, center: string, code: string, pin: string): Promise<void> {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(abs("/sign-in/learner"), { waitUntil: "domcontentloaded" });
  await page.locator('input[name="centerCode"]').fill(center);
  await page.locator('input[name="learnerCode"]').fill(code);
  await page.locator('input[name="pin"]').fill(pin);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), { timeout: 20_000 }).catch(async () => {
    const message = await page.locator("[role='alert']").innerText().catch(() => "Learner sign-in did not finish.");
    throw new Error(message);
  });
  await settle(page);
  if (new URL(page.url()).pathname.startsWith("/device-release")) {
    throw new Error("This phone is locked, so the sweep did not continue.");
  }
}

const PUBLIC_PAGES: Target[] = [
  { slug: "home", path: "/" },
  { slug: "sign-in-staff", path: "/sign-in/staff" },
  { slug: "sign-in-learner", path: "/sign-in/learner" },
  { slug: "device-release", path: "/device-release" },
  { slug: "opening", path: "/opening" },
  { slug: "kiosk-shell", path: "/kiosk-shell" },
];

const LEARNER_PAGES: Target[] = [
  { slug: "student", path: "/student" },
  { slug: "student-homework", path: "/student/homework" },
  {
    slug: "student-section",
    resolve: (page) => readList(page, "/student", /^\/student\/sections\/[^/]+$/),
  },
  {
    slug: "timetable",
    // The week link is on the section page, under "This section", not on the home page.
    resolve: async (page, opened) => {
      const section = opened.get("student-section");
      if (!section) return null;
      return readList(page, section, TIMETABLE);
    },
  },
];

const TEACHER_PAGES: Target[] = [
  { slug: "teacher", path: "/teacher" },
  { slug: "teacher-sections", path: "/teacher/sections" },
  { slug: "teacher-attendance", path: "/teacher/attendance" },
  { slug: "teacher-gradebook", path: "/teacher/gradebook" },
  {
    slug: "teacher-section-gradebook",
    resolve: (page) => readList(page, "/teacher/gradebook", /^\/teacher\/sections\/[^/]+\/gradebook$/),
  },
  {
    slug: "teacher-section-performance",
    resolve: (page) => readList(page, "/teacher/sections", /^\/teacher\/sections\/[^/]+\/performance$/),
  },
  {
    slug: "teacher-learner-performance",
    resolve: async (page) => {
      const section = await readList(page, "/teacher/sections", /^\/teacher\/sections\/[^/]+\/performance$/);
      if (!section) return null;
      return readList(page, section, /^\/teacher\/sections\/[^/]+\/performance\/[^/]+$/);
    },
  },
  { slug: "teacher-records", path: "/teacher/records" },
  { slug: "teacher-conflicts", path: "/teacher/conflicts" },
  {
    slug: "teacher-conflict",
    resolve: (page) => readList(page, "/teacher/conflicts", /^\/teacher\/conflicts\/[^/]+$/),
  },
  { slug: "courses", path: "/courses" },
  {
    slug: "course",
    resolve: (page) => readList(page, "/courses", /^\/courses\/[^/]+$/),
  },
  {
    slug: "timetable",
    resolve: (page) => readList(page, "/teacher/attendance", /^\/sections\/[^/]+\/timetable$/),
  },
  {
    slug: "attendance",
    resolve: async (page, opened) => {
      const timetable = opened.get("timetable");
      if (!timetable) return null;
      return firstAttendance(page, timetable);
    },
  },
  { slug: "handoff", path: "/handoff" },
  {
    slug: "handoff-report",
    resolve: (page) => readList(page, "/handoff", /^\/handoff\/[^/]+$/),
  },
];

const DIRECTOR_PAGES: Target[] = [
  { slug: "director", path: "/director" },
  { slug: "director-check-ins", path: "/director/check-ins" },
  { slug: "director-performance", path: "/director/performance" },
  {
    slug: "director-section-performance",
    resolve: (page) => readList(page, "/director/performance", /^\/director\/sections\/[^/]+\/performance$/),
  },
  {
    slug: "director-learner-performance",
    resolve: async (page) => {
      const section = await readList(page, "/director/performance", /^\/director\/sections\/[^/]+\/performance$/);
      if (!section) return null;
      return readList(page, section, /^\/director\/sections\/[^/]+\/performance\/[^/]+$/);
    },
  },
  { slug: "director-notes", path: "/director/notes" },
  {
    slug: "director-note",
    resolve: (page) => readList(page, "/director/notes", /^\/director\/notes\/[^/]+$/),
  },
  { slug: "director-skill-tags", path: "/director/skill-tags" },
  { slug: "courses", path: "/courses" },
  {
    slug: "course",
    resolve: (page) => readList(page, "/courses", /^\/courses\/[^/]+$/),
  },
  {
    slug: "timetable",
    resolve: (page) => readList(page, "/director", /^\/sections\/[^/]+\/timetable$/),
  },
  {
    slug: "attendance",
    resolve: async (page, opened) => {
      const timetable = opened.get("timetable");
      if (!timetable) return null;
      return firstAttendance(page, timetable);
    },
  },
  { slug: "handoff", path: "/handoff" },
  {
    slug: "handoff-report",
    resolve: (page) => readList(page, "/handoff", /^\/handoff\/[^/]+$/),
  },
  { slug: "audit", path: "/audit" },
  { slug: "export", path: "/export" },
];

const ADMIN_PAGES: Target[] = [
  { slug: "admin", path: "/admin" },
  { slug: "audit", path: "/audit" },
  { slug: "export", path: "/export" },
];

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function screenshotTable(role: string, folder: string, srcPrefix: string): string {
  if (!existsSync(folder)) return "";
  const pages = new Map<string, Set<string>>();
  for (const file of readdirSync(folder)) {
    const match = /^(.+)-(375|768|1366)\.png$/.exec(file);
    if (!match) continue;
    const slug = match[1] ?? "";
    const width = match[2] ?? "";
    const widths = pages.get(slug) ?? new Set<string>();
    widths.add(width);
    pages.set(slug, widths);
  }
  const order = captured.filter((item) => item.role === role).map((item) => item.slug);
  const slugs = [...pages.keys()].sort((a, b) => {
    const left = order.indexOf(a);
    const right = order.indexOf(b);
    if (left === -1 && right === -1) return a.localeCompare(b);
    if (left === -1) return 1;
    if (right === -1) return -1;
    return left - right;
  });
  const rows = slugs
    .map((slug) => {
      const cells = ["375", "768", "1366"]
        .map((width) => {
          const file = `${slug}-${width}.png`;
          if (!pages.get(slug)?.has(width)) return "<td></td>";
          const src = `${srcPrefix}/${esc(file)}`;
          return `<td><a href="${src}"><img src="${src}" alt="${esc(slug)} ${width}"></a></td>`;
        })
        .join("");
      return `<tr><th>${esc(slug)}</th>${cells}</tr>`;
    })
    .join("\n");
  return `<table><thead><tr><th>Page</th><th>375</th><th>768</th><th>1366</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function writeIndex(): void {
  const roles = readdirSync(OUT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const sections = roles.map((role) => {
    const light = screenshotTable(role, path.join(OUT, role), esc(role));
    const darkDir = path.join(OUT, role, "dark");
    const dark = screenshotTable(role, darkDir, `${esc(role)}/dark`);
    const darkBlock = dark ? `<h3>Dark</h3>${dark}` : "";
    return `<section><h2>${esc(role)}</h2>${light}${darkBlock}</section>`;
  });
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>UX screenshots</title>
<style>
  body { margin: 1rem; color: #1e293b; font-family: sans-serif; }
  section { margin: 0 0 2rem; }
  table { border-collapse: collapse; }
  th, td { border-bottom: 1px solid #cbd5e1; padding: 0.5rem; text-align: left; vertical-align: top; }
  img { width: 180px; height: auto; border: 1px solid #cbd5e1; }
</style>
</head>
<body>
<h1>UX screenshots</h1>
${sections.join("\n")}
</body>
</html>
`;
  writeFileSync(path.join(OUT, "index.html"), html);
}

function required(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

async function openContext(browser: Browser, theme: "light" | "dark"): Promise<BrowserContext> {
  const context = await browser.newContext();
  if (theme === "dark") {
    // Set before the first page load, so the boot script paints dark immediately.
    await context.addInitScript((key) => {
      try {
        localStorage.setItem(key, "dark");
      } catch {
        // A blocked store leaves this pass on the light theme.
      }
    }, THEME_STORAGE_KEY);
  }
  return context;
}

async function main(): Promise<void> {
  const browser = await chromium.launch({ headless: true });
  let failed = false;
  try {
    const adminEmail = required("SWEEP_ADMIN_EMAIL");
    const adminPassword = required("SWEEP_ADMIN_PASSWORD");
    const directorEmail = required("SWEEP_DIRECTOR_EMAIL");
    const directorPassword = required("SWEEP_DIRECTOR_PASSWORD");
    const teacherEmail = required("SWEEP_TEACHER_EMAIL");
    const teacherPassword = required("SWEEP_TEACHER_PASSWORD");
    const learnerCode = required("SWEEP_LEARNER_CODE");
    const learnerPin = required("SWEEP_LEARNER_PIN");
    const learnerCenter = required("SWEEP_LEARNER_CENTER") ?? "DEMO";

    const roles: { id: string; ready: boolean; missing: string; run: (page: Page, theme: "light" | "dark") => Promise<void> }[] = [
      {
        id: "admin",
        ready: Boolean(adminEmail && adminPassword),
        missing: "SWEEP_ADMIN_EMAIL and SWEEP_ADMIN_PASSWORD",
        run: async (page, theme) => {
          await signInStaff(page, adminEmail ?? "", adminPassword ?? "");
          await visit(page, "admin", ADMIN_PAGES, theme);
        },
      },
      {
        id: "director",
        ready: Boolean(directorEmail && directorPassword),
        missing: "SWEEP_DIRECTOR_EMAIL and SWEEP_DIRECTOR_PASSWORD",
        run: async (page, theme) => {
          await signInStaff(page, directorEmail ?? "", directorPassword ?? "");
          await visit(page, "director", DIRECTOR_PAGES, theme);
        },
      },
      {
        id: "teacher",
        ready: Boolean(teacherEmail && teacherPassword),
        missing: "SWEEP_TEACHER_EMAIL and SWEEP_TEACHER_PASSWORD",
        run: async (page, theme) => {
          await signInStaff(page, teacherEmail ?? "", teacherPassword ?? "");
          await visit(page, "teacher", TEACHER_PAGES, theme);
        },
      },
      {
        id: "learner",
        ready: Boolean(learnerCode && learnerPin),
        missing: "SWEEP_LEARNER_CODE and SWEEP_LEARNER_PIN",
        run: async (page, theme) => {
          await signInLearner(page, learnerCenter, learnerCode ?? "", learnerPin ?? "");
          await visit(page, "learner", LEARNER_PAGES, theme);
        },
      },
    ];

    for (const theme of ["light", "dark"] as const) {
    const publicContext = await openContext(browser, theme);
    const publicPage = await publicContext.newPage();
    await visit(publicPage, "public", PUBLIC_PAGES, theme);
    await publicContext.close();

    for (const role of roles) {
      if (!role.ready) {
        if (theme === "light") {
          const line = `${role.id}: skipped, set ${role.missing}`;
          skipped.push(line);
          console.log(line);
        }
        continue;
      }
      const context = await openContext(browser, theme);
      const page = await context.newPage();
      try {
        await role.run(page, theme);
      } catch (error) {
        failed = true;
        const message = error instanceof Error ? error.message : String(error);
        console.log(`${role.id} ${theme}: stopped. ${message}`);
      } finally {
        await context.close();
      }
    }
    }
  } finally {
    await browser.close();
  }

  writeIndex();
  console.log("");
  console.log(`Captured ${captured.length} pages. Gallery: ux-screenshots/index.html`);
  console.log("");
  console.log("Not opened: /session/clear (it ends the sign-in) and /handoff/<id>/print (loading it records a print request).");
  if (skipped.length > 0) {
    console.log("");
    console.log("Skipped:");
    for (const line of skipped) console.log(`- ${line}`);
  }
  console.log("");
  if (overflows.length === 0) {
    console.log("Horizontal overflow at 375px: none.");
  } else {
    console.log(`Horizontal overflow at 375px: ${overflows.length}`);
    for (const item of overflows) {
      console.log(`- ${item.role}/${item.slug} (${item.path}) ${item.scrollWidth} > ${item.innerWidth}`);
    }
  }
  if (failed) process.exitCode = 1;
}

void main();
