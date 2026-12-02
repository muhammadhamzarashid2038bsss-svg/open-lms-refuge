import type { ComponentProps, ReactNode } from "react";
import { cx } from "./tones";

// A shared computer at a centre is often a wide window. A form that runs the
// full window is hard to scan, so these cards stop at a reading width and
// stay left-aligned with the page title. Dashboard grids do not use this.
export const cardSurface = "rounded-2xl border border-slate-200 bg-page p-4 shadow-sm md:p-5";

export const contentCardClass = "content-card flex w-full max-w-3xl flex-col gap-4 text-left";

export function Card({ className, children, ...props }: ComponentProps<"section">) {
  return (
    <section className={cx(contentCardClass, cardSurface, className)} {...props}>
      {children}
    </section>
  );
}

export function FormCard({ className, children, ...props }: ComponentProps<"form">) {
  return (
    <form className={cx(contentCardClass, cardSurface, className)} {...props}>
      {children}
    </form>
  );
}

// One field per row on every screen. A shared phone is easier to fill when
// each label sits above a full-width box, inside the card's reading width.
export function FormFields({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4">{children}</div>;
}

export function FormActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">{children}</div>;
}
