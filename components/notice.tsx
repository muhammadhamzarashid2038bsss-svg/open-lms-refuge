"use client";

import type { ReactNode } from "react";
import { NOTICE_ERROR_MS, NOTICE_SUCCESS_MS } from "@/lib/ui/notice-timing";
import { NoticeFrame, noticeHasAction } from "@/src/components/ui/notice-frame";
import { syncStripCompact } from "@/src/components/ui/sync-strip";

export type NoticeTone = "error" | "success" | "warning" | "info" | "waiting";

const toneStyle: Record<NoticeTone, string> = {
  error: "border-rose-accent bg-rose-fill text-rose-ink",
  success: "border-mint-accent bg-mint-fill text-mint-ink",
  warning: "border-butter-accent bg-butter-fill text-butter-ink",
  info: "border-sky-accent bg-sky-fill text-sky-ink",
  waiting: "border-butter-accent bg-butter-fill text-butter-ink",
};

const toneBar: Record<NoticeTone, string> = {
  error: "bg-rose-accent",
  success: "bg-mint-accent",
  warning: "bg-butter-accent",
  info: "bg-sky-accent",
  waiting: "bg-butter-accent",
};

const toneLabel: Record<NoticeTone, string> = {
  error: "Error",
  success: "Saved",
  warning: "Check",
  info: "Note",
  waiting: "Waiting",
};

function NoticeIcon({ tone, compact }: { tone: NoticeTone; compact?: boolean }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": true as const,
    ...(compact ? { className: syncStripCompact.icon } : { width: 24, height: 24 }),
  };
  if (tone === "success") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
        <path d="M7.5 12.5 10.5 15.5 16.5 8.5" stroke="currentColor" strokeWidth="2" />
      </svg>
    );
  }
  if (tone === "info") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
        <path d="M12 11v6" stroke="currentColor" strokeWidth="2" />
        <circle cx="12" cy="8" r="1" fill="currentColor" />
      </svg>
    );
  }
  if (tone === "waiting") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
        <path d="M12 7v6l4 2" stroke="currentColor" strokeWidth="2" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M12 3 2 20h20L12 3Z" stroke="currentColor" strokeWidth="2" />
      <path d="M12 10v4" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="16.5" r="1" fill="currentColor" />
    </svg>
  );
}

export function Notice({
  tone,
  children,
  compact = false,
  result = false,
  fromQuery = false,
}: {
  tone: NoticeTone;
  children: ReactNode;
  // The learner homework strip. The accent bar and the one line stay at every width.
  compact?: boolean;
  /// A message after an action. Success waits 5s and an error waits 10s.
  result?: boolean;
  /// The text came from ?notice=. Dismissing it removes that parameter.
  fromQuery?: boolean;
}) {
  const body = (
    <>
      <span className={compact ? "shrink-0" : "mt-0.5 shrink-0"}>
        <NoticeIcon tone={tone} compact={compact} />
      </span>
      <span>
        <span className="font-semibold">{toneLabel[tone]}. </span>
        {children}
      </span>
    </>
  );
  const blocked = compact || noticeHasAction(children);
  const dismissible = (result || fromQuery) && !blocked;
  const autoMs = result && !blocked && tone === "success" ? NOTICE_SUCCESS_MS : result && !blocked && tone === "error" ? NOTICE_ERROR_MS : null;
  const panel = !compact ? (
      <p
        role={tone === "error" ? "alert" : "status"}
        className={`flex min-w-0 items-start gap-3 rounded-2xl border px-4 py-2.5 text-base font-medium leading-normal ${toneStyle[tone]} ${dismissible ? "pr-12" : ""}`}
      >
        {body}
      </p>
    ) : (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex min-w-0 overflow-hidden border ${syncStripCompact.radius} ${toneStyle[tone]}`}
    >
      {/* The bar stays at every width. A wide screen used to drop it and grow the text. */}
      <span className={`w-1.5 shrink-0 ${toneBar[tone]}`} aria-hidden="true" />
      <p className={`flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold leading-snug ${syncStripCompact.pad}`}>
        {body}
      </p>
    </div>
  );
  if (!dismissible) return panel;
  return (
    <NoticeFrame autoMs={autoMs} fromQuery={fromQuery} watch={`${tone}|${typeof children === "string" ? children : ""}`}>
      {panel}
    </NoticeFrame>
  );
}
