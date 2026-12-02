import type { ReactNode } from "react";

export function Shell({
  title,
  lede,
  wide,
  compact = false,
  srOnlyTitle = false,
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
  /// Home already says hello in the banner. The h1 stays for the page outline
  /// and is not painted again above that greeting.
  srOnlyTitle?: boolean;
  children: ReactNode;
}) {
  // Width lives on AppShell (max-w-7xl). A second column here is what made
  // desktop pages look like a phone. `wide` stays so existing pages compile.
  void wide;
  const stack = compact ? "gap-3" : "gap-4";
  const titleSize = srOnlyTitle ? "sr-only" : "min-w-0 break-words text-2xl font-semibold text-balance lg:text-3xl";
  const ledeSize = "text-base leading-normal text-pretty";
  return (
    <div className={`flex w-full min-w-0 flex-col text-ink ${stack}`}>
      <h1 className={titleSize}>{title}</h1>
      {lede ? <p className={`min-w-0 max-w-prose break-words ${ledeSize}`}>{lede}</p> : null}
      {children}
    </div>
  );
}

const focusClass =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ink";

// Signed-in pages set a solid role colour and white label text. The sign-in
// page has no role colour, so the button uses the page ink and the opposite
// text colour. That keeps "Sign in" readable when the page is dark.
export const buttonClass = `inline-flex min-h-11 w-full min-w-0 items-center justify-center rounded-lg bg-[var(--role-accent,var(--color-ink))] px-4 py-2.5 text-center text-base font-medium text-balance text-[var(--on-role-accent,var(--page))] disabled:opacity-60 sm:w-auto ${focusClass}`;

export const secondaryButtonClass = `inline-flex min-h-11 w-full min-w-0 items-center justify-center rounded-lg border border-line bg-card px-4 py-2.5 text-center text-base font-medium text-balance text-ink sm:w-auto ${focusClass}`;

export const inputClass = `min-h-11 w-full max-w-full rounded-lg border border-line bg-card px-4 py-2.5 text-base leading-normal text-ink ${focusClass}`;

export const labelClass = "flex min-w-0 flex-col gap-2 text-base font-medium";
