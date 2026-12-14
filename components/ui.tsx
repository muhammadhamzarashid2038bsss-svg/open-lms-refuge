import type { ReactNode } from "react";
import Link from "next/link";

export function Shell({
  title,
  lede,
  wide,
  compact = false,
  srOnlyTitle = false,
  suppressTitle = false,
  /// The grant report prints its own title. The page heading and the back
  /// link stay on screen and drop out of the paper copy.
  printPlain = false,
  backHref,
  backLabel,
  children,
}: {
  title: string;
  lede?: string;
  /// True keeps the usual wide column. "performance" uses that column until
  /// 1280px, then widens to 1152px so the tables fit. The title stays
  /// left-aligned with the paragraphs under it. Other pages do not use that width.
  wide?: boolean | "performance";
  /// A short way back, drawn above the title and on the same left edge.
  /// The visible words are "← Back". The full phrase stays for a screen reader.
  backHref?: string;
  backLabel?: string;
  /// Attendance uses this so a class of 15 or more still has room for two
  /// learner rows under the fixed header and the sync notice. Other pages
  /// keep the roomier title.
  compact?: boolean;
  /// Home already says hello in the banner. The h1 stays for the page outline
  /// and is not painted again above that greeting.
  srOnlyTitle?: boolean;
  /// Check-ins draws its own title inside the toolbar. Other pages keep the
  /// heading here so the page still has one h1.
  suppressTitle?: boolean;
  printPlain?: boolean;
  children: ReactNode;
}) {
  // Width lives on AppShell (max-w-7xl). A second column here is what made
  // desktop pages look like a phone. `wide` stays so existing pages compile.
  void wide;
  const stack = compact || srOnlyTitle ? "gap-3" : "gap-4";
  const titleSize = srOnlyTitle ? "sr-only" : "min-w-0 break-words text-2xl font-semibold text-balance lg:text-3xl";
  const ledeSize = "text-base leading-normal text-pretty";
  const backRest = backLabel?.replace(/^Back\s+/i, "") ?? "";
  const paper = printPlain ? "print:hidden" : "";
  return (
    <div className={`flex w-full min-w-0 flex-col text-ink ${stack}`}>
      {backHref && backLabel ? (
        <p className={`text-sm ${paper}`}>
          <Link
            href={backHref}
            className="inline-flex items-center gap-1 font-medium text-ink underline-offset-2 hover:underline"
          >
            <span aria-hidden="true">←</span>
            Back
            {backRest ? <span className="sr-only"> {backRest}</span> : null}
          </Link>
        </p>
      ) : null}
      {suppressTitle ? null : <h1 className={`${titleSize} ${paper}`}>{title}</h1>}
      {!suppressTitle && lede ? <p className={`min-w-0 max-w-prose break-words ${ledeSize} ${paper}`}>{lede}</p> : null}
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
