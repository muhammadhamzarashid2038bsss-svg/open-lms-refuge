import type { ReactNode } from "react";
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
    ...(compact ? { className: `${syncStripCompact.icon} md:size-6` } : { width: 24, height: 24 }),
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
}: {
  tone: NoticeTone;
  children: ReactNode;
  // Only a phone sync strip passes this. A saved or error notice stays large.
  compact?: boolean;
}) {
  const body = (
    <>
      <span className={compact ? "shrink-0 md:mt-0.5" : "mt-0.5 shrink-0"}>
        <NoticeIcon tone={tone} compact={compact} />
      </span>
      <span>
        <span className="font-semibold">{toneLabel[tone]}. </span>
        {children}
      </span>
    </>
  );
  if (!compact) {
    return (
      <p
        role={tone === "error" ? "alert" : "status"}
        className={`flex min-w-0 items-start gap-3 rounded-2xl border px-4 py-2.5 text-base font-medium leading-normal ${toneStyle[tone]}`}
      >
        {body}
      </p>
    );
  }
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex min-w-0 overflow-hidden border ${syncStripCompact.radius} md:rounded-2xl ${toneStyle[tone]}`}
    >
      <span className={`w-1.5 shrink-0 md:hidden ${toneBar[tone]}`} aria-hidden="true" />
      <p
        className={`flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold leading-snug md:items-start md:gap-3 md:text-base md:font-medium md:leading-normal ${syncStripCompact.pad} md:px-4 md:py-2.5`}
      >
        {body}
      </p>
    </div>
  );
}
