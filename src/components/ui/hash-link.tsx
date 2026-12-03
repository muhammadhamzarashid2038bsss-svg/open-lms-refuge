"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { hrefPath } from "@/lib/navigation";
import { normPath, samePageHash, scrollToNavHash } from "./nav-hash";

// Next.js treats a hash on the page you already have open as "nothing to do",
// so the card never moves. A new tab or a modified click still uses the link
// as written. A shared phone often opens the menu, taps, and expects the card.
export function HashLink({
  href,
  className,
  children,
  ariaCurrent,
  onActivate,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  ariaCurrent?: "page";
  onActivate?: () => void;
}) {
  const pathname = usePathname() ?? "/";
  const hasHash = href.includes("#");
  return (
    <Link
      href={href.startsWith("#") ? `${pathname}${href}` : href}
      scroll={!hasHash}
      className={className}
      aria-current={ariaCurrent}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        onActivate?.();
        const hash = samePageHash(href, pathname);
        const samePage = hash !== null || normPath(hrefPath(href)) === normPath(pathname);
        if (!samePage) return;
        // A full navigation back to this same page reloads it. Move within
        // the page instead: to the card, or back to the top for Home.
        event.preventDefault();
        if (!hash) {
          if (window.location.hash) {
            window.history.pushState(null, "", `${window.location.pathname}${window.location.search}`);
            window.dispatchEvent(new HashChangeEvent("hashchange"));
          }
          scrollToNavHash("");
          return;
        }
        // Keep the path the browser already has, including a week query, so
        // jumping to a card does not reload the home or drop that query.
        const nextUrl = `${window.location.pathname}${window.location.search}${hash}`;
        const here = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (here !== nextUrl) window.history.pushState(null, "", nextUrl);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      }}
    >
      {children}
    </Link>
  );
}
