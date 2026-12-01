import type { ReactNode } from "react";

export type NoticeTone = "error" | "success" | "warning" | "info" | "waiting";

const toneStyle: Record<NoticeTone, string> = {
  error: "border-rose-accent bg-rose-fill text-rose-ink",
  success: "border-mint-accent bg-mint-fill text-mint-ink",
  warning: "border-butter-accent bg-butter-fill text-butter-ink",
  info: "border-sky-accent bg-sky-fill text-sky-ink",
  waiting: "border-butter-accent bg-butter-fill text-butter-ink",
};

const toneLabel: Record<NoticeTone, string> = {
  error: "Error",
  success: "Saved",
  warning: "Check",
  info: "Note",
  waiting: "Waiting",
};

function NoticeIcon({ tone }: { tone: NoticeTone }) {
  const common = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", "aria-hidden": true as const };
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

export function Notice({ tone, children }: { tone: NoticeTone; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`flex min-w-0 items-start gap-3 rounded-2xl border px-4 py-2.5 text-base font-medium leading-normal ${toneStyle[tone]}`}
    >
      <span className="mt-0.5 shrink-0">
        <NoticeIcon tone={tone} />
      </span>
      <span>
        <span className="font-semibold">{toneLabel[tone]}. </span>
        {children}
      </span>
    </p>
  );
}
