"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react";
import type { RoleName } from "@/lib/auth/permissions";
import { currentDestinationId, roleLabel } from "@/lib/navigation";
import { productName } from "@/lib/product";
import { Badge } from "./badge";
import { Button } from "./button";
import { navOwnsPath, shellNavigation } from "./nav-config";
import { ROLE_TONE, toneClasses, cx } from "./tones";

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
  const items = shellNavigation(role);
  const tone = toneClasses[ROLE_TONE[role]];
  const current = navOwnsPath(items, pathname) ? currentDestinationId(role, pathname, hash) : null;
  return (
    <nav aria-label="Main">
      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          const active = item.id === current;
          const Icon = item.icon;
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={onNavigate}
                className={cx(
                  "flex min-h-12 items-center gap-3 rounded-lg px-3 py-2 text-base font-medium leading-5",
                  active ? cx(tone.fill, tone.ink) : "text-ink hover:bg-ink/5",
                )}
              >
                <Icon aria-hidden="true" className={cx("size-6 shrink-0", active ? tone.accentText : "text-muted")} />
                <span className="min-w-0 break-words">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function AppShell({
  role,
  userName,
  children,
  onSignOut,
}: {
  role: RoleName;
  userName: string;
  children: ReactNode;
  onSignOut?: () => void;
}) {
  const pathname = usePathname() ?? "/";
  const [hash, setHash] = useState("");
  const [open, setOpen] = useState(false);
  const drawerId = useId();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const tone = ROLE_TONE[role];

  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [pathname]);

  useEffect(() => {
    setOpen(false);
  }, [pathname, hash]);

  useEffect(() => {
    if (open || !returnFocus.current) return;
    returnFocus.current = false;
    menuButtonRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => {
    if (open) returnFocus.current = true;
    setOpen(false);
  };

  return (
    <div className="app-foundation min-h-dvh">
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-4 lg:overflow-y-auto lg:border-r lg:border-ink/15 lg:bg-page lg:px-3 lg:py-4">
          <p className="break-words px-3 text-lg font-semibold leading-tight text-ink">{productName}</p>
          <ShellNav role={role} pathname={pathname} hash={hash} onNavigate={close} />
        </aside>
        <div className="flex min-h-dvh min-w-0 flex-col">
          <header className="sticky top-0 z-30 border-b border-ink/15 bg-page">
            <div className="flex items-center gap-2 px-3 py-2">
              <button
                ref={menuButtonRef}
                type="button"
                className="inline-flex size-12 shrink-0 items-center justify-center rounded-lg border-2 border-ink text-ink lg:hidden"
                aria-expanded={open}
                aria-controls={drawerId}
                onClick={() => setOpen((value) => !value)}
              >
                {open ? <X aria-hidden="true" className="size-6" /> : <Menu aria-hidden="true" className="size-6" />}
                <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
              </button>
              <p className="min-w-0 flex-1 truncate text-lg font-semibold text-ink lg:hidden">{productName}</p>
              <div className="hidden min-w-0 flex-1 items-center justify-end gap-2 lg:flex">
                <p className="min-w-0 break-words text-right text-base font-semibold leading-5 text-ink">{userName}</p>
                <Badge tone={tone}>{roleLabel(role)}</Badge>
              </div>
              <Button variant="secondary" className="shrink-0 whitespace-nowrap px-3" onClick={onSignOut}>
                <LogOut aria-hidden="true" className="size-5" />
                Sign out
              </Button>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2 px-3 pb-3 lg:hidden">
              <p className="min-w-0 break-words text-base font-semibold leading-5 text-ink">{userName}</p>
              <Badge tone={tone}>{roleLabel(role)}</Badge>
            </div>
          </header>
          <main id="main-content" className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-4 py-6">
            {children}
          </main>
        </div>
      </div>
      {open ? (
        <div className="lg:hidden">
          <button type="button" className="fixed inset-0 z-40 bg-ink/40" aria-label="Close menu" onClick={close} />
          {/* Full width below 640px so the top bar is covered. A half-visible Sign out button was getting sliced on a 375px phone. */}
          <div
            id={drawerId}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="fixed inset-y-0 left-0 z-50 flex w-full flex-col gap-4 overflow-y-auto border-r border-ink/15 bg-page px-3 py-4 sm:max-w-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 break-words text-lg font-semibold text-ink">{productName}</p>
              <button
                type="button"
                className="inline-flex size-12 shrink-0 items-center justify-center rounded-lg border-2 border-ink"
                onClick={close}
              >
                <X aria-hidden="true" className="size-6" />
                <span className="sr-only">Close menu</span>
              </button>
            </div>
            <ShellNav role={role} pathname={pathname} hash={hash} onNavigate={close} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
