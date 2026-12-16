"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react";
import { LanguageSelector } from "@/components/i18n/language-selector";
import { useT } from "@/components/i18n/locale-provider";
import { navMessageKey, roleMessageKey } from "@/lib/i18n/nav";
import { DrawerThemeSwitch, ThemeToggle } from "./theme-toggle";
import type { RoleName } from "@/lib/auth/permissions";
import { currentDestinationId } from "@/lib/navigation";
import { productName } from "@/lib/product";
import { Badge } from "./badge";
import { Button } from "./button";
import { CenterClock } from "./center-clock";
import { HashLink } from "./hash-link";
import { NAV_HASH_WAIT_MS, scrollToNavHash } from "./nav-hash";
import { navOwnsPath, shellNavigation } from "./nav-config";
import { ROLE_TONE, toneClasses, cx } from "./tones";

// Same 700 shades as the dashboard action buttons, so a submit matches the role.
const roleAccentClass: Record<RoleName, string> = {
  STUDENT: "[--role-accent:var(--sky-solid)]",
  TEACHER: "[--role-accent:var(--lavender-solid)]",
  CENTER_DIRECTOR: "[--role-accent:var(--peach-solid)]",
  ADMIN: "[--role-accent:var(--pink-solid)]",
  PARENT: "[--role-accent:var(--stone-solid)]",
};

function ShellNav({
  role,
  pathname,
  hash,
  onNavigate,
}: {
  role: RoleName;
  pathname: string;
  hash: string;
  onNavigate: () => void;
}) {
  const t = useT();
  const items = shellNavigation(role);
  const tone = toneClasses[ROLE_TONE[role]];
  // "This phone" and "Home" share /teacher. Only the hash decides between
  // them. A plain Home click must clear a leftover #this-phone, or the phone
  // item stays highlighted on the home page.
  const current = navOwnsPath(items, pathname) ? currentDestinationId(role, pathname, hash) : null;
  return (
    <nav
      aria-label={t("common.mainMenu")}
      className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:[scrollbar-color:var(--line)_transparent] lg:[scrollbar-width:thin]"
    >
      <ul className="flex flex-col gap-1 lg:gap-0.5">
        {items.map((item) => {
          const active = item.id === current;
          const labelKey = navMessageKey(role, item.id);
          const label = labelKey ? t(labelKey) : item.label;
          const Icon = item.icon;
          return (
            <li key={item.id}>
              <HashLink
                href={item.href}
                ariaCurrent={active ? "page" : undefined}
                onActivate={onNavigate}
                className={cx(
                  "flex min-h-11 min-w-0 items-center gap-3 rounded-lg px-4 py-2.5 text-base font-medium leading-normal text-balance lg:min-h-10 lg:px-3 lg:py-1.5",
                  active ? cx(tone.fill, tone.ink) : "text-ink hover:bg-ink/5",
                )}
              >
                <Icon aria-hidden="true" className={cx("size-5 shrink-0", active ? tone.accentText : "text-muted")} />
                <span className="min-w-0 break-words">{label}</span>
              </HashLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "");
  return letters.join("") || "?";
}

export function AppShell({
  role,
  userName,
  children,
  onSignOut,
  signOut,
  timeZone,
}: {
  role: RoleName;
  userName: string;
  children: ReactNode;
  onSignOut?: () => void;
  /// The live app passes the existing sign-out control. The preview passes a callback instead.
  signOut?: ReactNode;
  timeZone?: string | null;
}) {
  const pathname = usePathname() ?? "/";
  const t = useT();
  const [hash, setHash] = useState("");
  // The open flag belongs to one route. A new path or hash closes the drawer
  // during render, including back and forward, without an effect.
  const routeKey = `${pathname}${hash}`;
  const [menuState, setMenuState] = useState({ open: false, routeKey });
  if (menuState.routeKey !== routeKey) {
    setMenuState({ open: false, routeKey });
  }
  const open = menuState.routeKey === routeKey && menuState.open;
  const setOpen = (next: boolean | ((value: boolean) => boolean)) => {
    setMenuState((current) => {
      const currentOpen = current.routeKey === routeKey && current.open;
      const value = typeof next === "function" ? next(currentOpen) : next;
      return { open: value, routeKey };
    });
  };
  const drawerId = useId();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const tone = ROLE_TONE[role];

  useEffect(() => {
    let stopped = false;
    let observer: MutationObserver | null = null;
    let giveUp = 0;
    const scrollWhenReady = (next: string) => {
      observer?.disconnect();
      window.clearTimeout(giveUp);
      observer = null;
      if (!next) return;
      if (scrollToNavHash(next)) return;
      // The card is rendered with the home data, which can arrive after the
      // address has already changed. Watch until it exists, then stop.
      observer = new MutationObserver(() => {
        if (stopped) return;
        if (!scrollToNavHash(window.location.hash)) return;
        observer?.disconnect();
        observer = null;
        window.clearTimeout(giveUp);
      });
      observer.observe(document.body, { childList: true, subtree: true });
      giveUp = window.setTimeout(() => {
        observer?.disconnect();
        observer = null;
      }, NAV_HASH_WAIT_MS);
    };
    const read = () => {
      const next = window.location.hash;
      setHash(next);
      if (next) scrollWhenReady(next);
    };
    read();
    // The address can gain its hash a frame after the new page is shown.
    const frame = window.requestAnimationFrame(read);
    window.addEventListener("hashchange", read);
    window.addEventListener("popstate", read);
    return () => {
      stopped = true;
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.clearTimeout(giveUp);
      window.removeEventListener("hashchange", read);
      window.removeEventListener("popstate", read);
    };
  }, [pathname]);

  useEffect(() => {
    if (open || !returnFocus.current) return;
    returnFocus.current = false;
    menuButtonRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (open) returnFocus.current = true;
      setMenuState((current) => {
        if (!current.open || current.routeKey !== routeKey) return current;
        return { open: false, routeKey: current.routeKey };
      });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, routeKey]);

  const close = () => {
    if (open) returnFocus.current = true;
    setOpen(false);
  };

  const quietSignOut = signOut ?? (
    <Button variant="ghost" className="shrink-0 px-3" onClick={onSignOut}>
      <LogOut aria-hidden="true" className="size-4" />
      {t("common.signOut")}
    </Button>
  );

  return (
    <div className={cx("app-foundation min-h-dvh text-base leading-normal [--on-role-accent:var(--on-accent)]", roleAccentClass[role])}>
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[16rem_minmax(0,1fr)] print:block">
        {/* The column is the viewport height and does not scroll. Only the
            link list scrolls, so the clock stays pinned on a short laptop. */}
        <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden lg:border-r lg:border-line lg:bg-page lg:px-3 lg:py-4 print:hidden">
          <p className="min-w-0 shrink-0 break-words px-3 pb-3 text-base font-semibold text-balance text-ink">{productName}</p>
          <ShellNav role={role} pathname={pathname} hash={hash} onNavigate={close} />
          <div className="flex shrink-0 justify-center border-t border-line px-3 pt-3">
            <CenterClock timeZone={timeZone} role={role} variant="sidebar" />
          </div>
        </aside>
        <div className="flex min-h-dvh min-w-0 flex-col">
          <header className="sticky top-0 z-30 h-14 border-b border-line bg-page print:hidden">
            <div className="flex h-14 items-center gap-2 px-3">
              <button
                ref={menuButtonRef}
                type="button"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-ink/5 lg:hidden"
                aria-expanded={open}
                aria-controls={drawerId}
                onClick={() => setOpen((value) => !value)}
              >
                {open ? <X aria-hidden="true" className="size-5" /> : <Menu aria-hidden="true" className="size-5" />}
                <span className="sr-only">{open ? t("common.closeMenu") : t("common.openMenu")}</span>
              </button>
              <p className="min-w-0 flex-1 truncate text-base font-semibold text-ink lg:hidden">{productName}</p>
              <div className="min-w-0 lg:hidden">
                <CenterClock timeZone={timeZone} role={role} variant="bar" />
              </div>
              <button
                type="button"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-chip text-sm font-semibold text-ink lg:hidden"
                aria-label={userName}
                onClick={() => setOpen(true)}
              >
                {initials(userName)}
              </button>
              <div className="ml-auto hidden min-w-0 items-center justify-end gap-2 lg:flex">
                <p className="min-w-0 truncate text-base font-semibold text-ink">{userName}</p>
                <Badge tone={tone}>{t(roleMessageKey(role))}</Badge>
                <LanguageSelector />
                <ThemeToggle placement="down" />
                {quietSignOut}
              </div>
            </div>
          </header>
          <main id="main-content" className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-4">
            {children}
          </main>
        </div>
      </div>
      {open ? (
        <div className="lg:hidden print:hidden">
          <button type="button" className="fixed inset-0 z-40 bg-ink/40" aria-label={t("common.closeMenu")} onClick={close} />
          <div
            id={drawerId}
            role="dialog"
            aria-modal="true"
            aria-label={t("common.menu")}
            className="fixed inset-y-0 left-0 z-50 flex w-full flex-col gap-4 overflow-x-hidden overflow-y-auto border-r border-line bg-page px-3 py-4 sm:max-w-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 break-words px-4 text-base font-semibold text-ink">{productName}</p>
              <button
                type="button"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-ink"
                onClick={close}
              >
                <X aria-hidden="true" className="size-5" />
                <span className="sr-only">{t("common.closeMenu")}</span>
              </button>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2 px-4">
              <p className="min-w-0 break-words text-base font-semibold text-ink">{userName}</p>
              <Badge tone={tone}>{t(roleMessageKey(role))}</Badge>
            </div>
            <ShellNav role={role} pathname={pathname} hash={hash} onNavigate={close} />
            <div className="mt-auto flex flex-col items-stretch gap-3">
              <div className="flex justify-start px-4">
                <CenterClock timeZone={timeZone} role={role} variant="drawer" />
              </div>
              <div className="flex flex-col border-t border-line pt-2">
                <LanguageSelector placement="drawer" />
                <DrawerThemeSwitch />
                {/* Same left edge and height as Dark mode. The ghost Sign out
                    button is forced full width here only; the top bar is unchanged. */}
                <div className="w-full [&_button]:h-11 [&_button]:min-h-11 [&_button]:w-full! [&_button]:justify-start [&_button]:rounded-lg [&_button]:px-4 [&_button]:sm:w-full!">
                  {quietSignOut}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
