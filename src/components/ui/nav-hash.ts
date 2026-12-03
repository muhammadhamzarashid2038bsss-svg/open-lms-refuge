// A home card is often not in the page yet: the home waits on the network,
// and the first paint is only "Loading your page…". Scrolling in that moment
// misses the card. The menu stops waiting after a few seconds so a shared
// phone does not keep watching the page for the rest of the visit.

export const NAV_HASH_WAIT_MS = 8000;

export function normPath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1);
  return pathname || "/";
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// A hash with no path, or a hash on the page already open. A link to another
// page is left for the router, which then scrolls once that page's card exists.
export function samePageHash(href: string, pathname: string): string | null {
  const mark = href.indexOf("#");
  if (mark === -1) return null;
  const hash = href.slice(mark);
  if (hash === "#") return null;
  const path = href.slice(0, mark);
  if (path.length === 0 || normPath(path) === normPath(pathname)) return hash;
  return null;
}

export function scrollToNavHash(hash: string): boolean {
  const behavior = prefersReducedMotion() ? "auto" : "smooth";
  if (!hash || hash === "#") {
    window.scrollTo({ top: 0, behavior });
    return true;
  }
  const id = decodeURIComponent(hash.startsWith("#") ? hash.slice(1) : hash);
  const target = document.getElementById(id);
  if (!target) return false;
  target.scrollIntoView({ block: "start", behavior });
  return true;
}
