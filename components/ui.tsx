import type { ReactNode } from "react";

export function Shell({
  title,
  lede,
  wide,
  compact = false,
  children,
}: {
  title: string;
  lede?: string;
  /// True keeps the usual wide column. "performance" uses that column until
  /// 1280px, then widens to 1152px so the tables fit. The title and the
  /// introduction stay at the usual reading width and sit in the middle of
  /// that wider area. w-full keeps a short title the full reading width, so
  /// its left edge matches the paragraphs. The words themselves stay
  /// left-aligned. Other pages do not use that width.
  wide?: boolean | "performance";
  /// Attendance uses this so a class of 15 or more still has room for two
  /// learner rows under the fixed header and the sync notice. Other pages
  /// keep the roomier title.
  compact?: boolean;
  children: ReactNode;
}) {
  // Width lives on AppShell (max-w-7xl). A second column here is what made
  // desktop pages look like a phone. `wide` stays so existing pages compile.
  void wide;
  const stack = compact ? "gap-3" : "gap-4";
  const titleSize = compact
    ? "text-xl font-semibold leading-tight"
    : "text-2xl font-semibold leading-tight lg:text-3xl";
  return (
    <div className={`flex w-full min-w-0 flex-col text-ink ${stack}`}>
      <h1 className={`min-w-0 break-words text-balance ${titleSize}`}>{title}</h1>
      {lede ? <p className="min-w-0 max-w-prose break-words text-pretty text-base leading-normal">{lede}</p> : null}
      {children}
    </div>
  );
}

const focusClass =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ink";

export const buttonClass = `inline-flex min-h-12 w-full min-w-0 items-center justify-center rounded-lg border border-ink bg-ink px-4 py-2.5 text-center text-base font-medium text-balance break-words text-white disabled:opacity-60 sm:w-auto ${focusClass}`;

export const secondaryButtonClass = `inline-flex min-h-12 w-full min-w-0 items-center justify-center rounded-lg border border-slate-200 bg-page px-4 py-2.5 text-center text-base font-medium text-balance break-words text-ink sm:w-auto ${focusClass}`;

export const inputClass = `min-h-12 w-full max-w-full rounded-lg border border-slate-200 bg-page px-4 py-2.5 text-base leading-normal text-ink ${focusClass}`;

export const labelClass = "flex min-w-0 flex-col gap-1 text-base font-medium";
