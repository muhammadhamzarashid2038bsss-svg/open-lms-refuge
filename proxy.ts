import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "./lib/auth/constants";

// Export, audit, and handoff show donor files, the change log, and class
// handover reports. A shared phone or a school proxy must not keep a copy.
// The same list also sends a signed-out visitor to the sign-in page. The
// pages still check the real session and the person's role.
const PROTECTED = [
  "/opening",
  "/student",
  "/teacher",
  "/director",
  "/admin",
  "/parent",
  "/courses",
  "/sections",
  "/export",
  "/audit",
  "/handoff",
];

// The cookie check only sends people to the right screen. It is not the
// permission check. Pages, API routes, and database queries check the session
// again. Proxy runs before the page, including on a shared phone that still
// has an old cookie name sitting in the browser.
export function proxy(request: NextRequest) {
  // A server action posts back to the page, including sign-out. Redirecting
  // that post makes the browser report an unexpected response and can leave
  // the previous account on screen.
  if (request.headers.has("next-action")) {
    const response = NextResponse.next();
    const actionPath = request.nextUrl.pathname;
    const parentPage = actionPath === "/parent" || actionPath.startsWith("/parent/");
    if (parentPage) response.headers.set("Cache-Control", "no-store");
    return response;
  }

  const path = request.nextUrl.pathname;
  const signedIn = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  const isProtected = PROTECTED.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
  // /session/clear is neither of these. It deletes a dead cookie. Treating it
  // as a public sign-in page would send that cookie straight back to /opening.
  const isPublicAuth = path === "/" || path.startsWith("/sign-in") || path === "/device-release";

  if (isProtected && !signedIn) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (isPublicAuth && signedIn && path !== "/device-release") {
    return NextResponse.redirect(new URL("/opening", request.url));
  }

  const response = NextResponse.next();
  if (isProtected) response.headers.set("Cache-Control", "no-store");
  return response;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|.*\\..*).*)"],
};
