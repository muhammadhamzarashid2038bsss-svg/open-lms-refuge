"use client";

import { isValidElement, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { NOTICE_FADE_MS } from "@/lib/ui/notice-timing";

type Hold = { hover: boolean; focus: boolean; hidden: boolean };

export function noticeHasAction(node: ReactNode): boolean {
  if (node == null || typeof node === "boolean" || typeof node === "string" || typeof node === "number") return false;
  if (Array.isArray(node)) return node.some(noticeHasAction);
  if (!isValidElement(node)) return false;
  const type = node.type;
  if (type === "a" || type === "button") return true;
  const props = node.props as { href?: unknown; children?: ReactNode };
  if (typeof props.href === "string") return true;
  const name = typeof type === "function" ? type.name : "";
  if (name === "Button" || name === "Link") return true;
  return noticeHasAction(props.children);
}

function clearNoticeQuery() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("notice")) return;
  url.searchParams.delete("notice");
  const query = url.searchParams.toString();
  window.history.replaceState(window.history.state, "", `${url.pathname}${query ? `?${query}` : ""}${url.hash}`);
}

/// Wraps a result notice. The timer pauses while the pointer is over it,
/// while focus is inside a control, and while the tab is hidden. A new
/// message starts the wait again. The close button is the only way to
/// dismiss a notice that has no timer.
export function NoticeFrame({
  autoMs,
  fromQuery = false,
  watch,
  children,
}: {
  autoMs: number | null;
  fromQuery?: boolean;
  watch: string;
  children: ReactNode;
}) {
  const [phase, setPhase] = useState<"show" | "leave" | "gone">("show");
  const [hold, setHold] = useState<Hold>({ hover: false, focus: false, hidden: false });
  const [shownFor, setShownFor] = useState({ watch, autoMs });
  const remaining = useRef(autoMs ?? 0);
  const countedFor = useRef({ watch, autoMs });
  const started = useRef(0);
  const shell = useRef<HTMLDivElement>(null);
  // A new message, or a new wait, brings a dismissed notice back. This is
  // adjusted while rendering so the timer starts from the new message.
  if (shownFor.watch !== watch || shownFor.autoMs !== autoMs) {
    setShownFor({ watch, autoMs });
    setPhase("show");
  }

  const dismiss = useCallback(() => {
    if (fromQuery) clearNoticeQuery();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPhase("gone");
      return;
    }
    const node = shell.current;
    if (node) node.style.height = `${node.offsetHeight}px`;
    setPhase("leave");
  }, [fromQuery]);

  useEffect(() => {
    if (phase !== "show") return;
    const node = shell.current;
    if (!node) return;
    node.style.height = "";
    node.style.opacity = "";
  }, [phase, watch]);

  useEffect(() => {
    if (phase !== "show" || autoMs === null) return;
    if (countedFor.current.watch !== watch || countedFor.current.autoMs !== autoMs) {
      countedFor.current = { watch, autoMs };
      remaining.current = autoMs;
    }
    if (hold.hover || hold.focus || hold.hidden) return;
    if (remaining.current <= 0) {
      dismiss();
      return;
    }
    started.current = Date.now();
    const id = window.setTimeout(() => {
      remaining.current = 0;
      dismiss();
    }, remaining.current);
    return () => {
      remaining.current = Math.max(0, remaining.current - (Date.now() - started.current));
      window.clearTimeout(id);
    };
  }, [phase, autoMs, hold, watch, dismiss]);

  useEffect(() => {
    if (phase !== "leave") return;
    const node = shell.current;
    const frame = window.requestAnimationFrame(() => {
      if (!node) return;
      node.style.height = "0px";
      node.style.opacity = "0";
    });
    const id = window.setTimeout(() => setPhase("gone"), NOTICE_FADE_MS);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(id);
    };
  }, [phase]);

  useEffect(() => {
    function onVisibility() {
      const hidden = document.visibilityState === "hidden";
      setHold((current) => ({ ...current, hidden }));
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  if (phase === "gone") return null;

  return (
    <div
      ref={shell}
      className="overflow-hidden transition-[height,opacity] duration-200 ease-out motion-reduce:transition-none"
      onMouseEnter={() => setHold((current) => ({ ...current, hover: true }))}
      onMouseLeave={() => setHold((current) => ({ ...current, hover: false }))}
      onFocus={(event) => {
        const role = (event.target as HTMLElement).getAttribute("role");
        // An error notice focuses itself so it can be read. That focus
        // must not freeze the timer. A button inside the notice does.
        if (role === "alert" || role === "status") return;
        setHold((current) => ({ ...current, focus: true }));
      }}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        setHold((current) => ({ ...current, focus: false }));
      }}
    >
      <div className="relative">
        {children}
        <button
          type="button"
          aria-label="Dismiss"
          className="absolute top-2 right-2 inline-flex size-10 items-center justify-center rounded-md text-current focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ink"
          onClick={() => dismiss()}
        >
          <span aria-hidden="true" className="text-xl leading-none">
            ×
          </span>
        </button>
      </div>
    </div>
  );
}
