import type { ComponentProps } from "react";
import { cx } from "./tones";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const variantClass: Record<ButtonVariant, string> = {
  primary: "border border-ink bg-ink text-page hover:bg-ink/90",
  secondary: "border border-slate-200 bg-page text-ink hover:bg-ink/5",
  ghost: "border border-transparent bg-transparent text-ink hover:bg-ink/5",
  // Rose ink, not the bright accent, so the label stays readable.
  danger: "border border-rose-ink bg-rose-ink text-page hover:bg-rose-ink/90",
};

export function Button({
  variant = "primary",
  className,
  type = "button",
  ref,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-base font-medium text-balance disabled:opacity-60 sm:w-auto",
        variantClass[variant],
        className,
      )}
      {...props}
    />
  );
}
