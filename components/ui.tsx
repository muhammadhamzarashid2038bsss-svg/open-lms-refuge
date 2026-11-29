import type { ReactNode } from "react";

export function Shell({
  title,
  lede,
  wide,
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
  children: ReactNode;
}) {
  const width = wide === "performance" ? "max-w-3xl xl:max-w-6xl" : wide ? "max-w-3xl" : "max-w-lg";
  const reading = wide === "performance" ? "w-full max-w-3xl xl:mx-auto" : "";
  return (
    <main id="main-content" className={`mx-auto flex w-full flex-col gap-6 bg-white px-4 py-8 text-zinc-950 ${width}`}>
      <h1 className={`text-3xl font-semibold leading-tight ${reading}`}>{title}</h1>
      {lede ? <p className={`text-lg leading-7 ${reading}`}>{lede}</p> : null}
      {children}
    </main>
  );
}

const focusClass =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-zinc-950";

export const buttonClass = `inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-zinc-950 px-4 text-lg font-medium text-white disabled:opacity-60 ${focusClass}`;

export const secondaryButtonClass = `inline-flex min-h-12 w-full items-center justify-center rounded-lg border-2 border-zinc-950 bg-white px-4 text-lg font-medium text-zinc-950 ${focusClass}`;

export const inputClass = `min-h-12 w-full rounded-lg border-2 border-zinc-950 bg-white px-3 text-lg text-zinc-950 ${focusClass}`;

export const labelClass = "flex flex-col gap-2 text-base font-medium";
