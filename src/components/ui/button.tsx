import type { ComponentProps } from "react";
import { cx } from "./tones";

type ButtonVariant = "primary" | "secondary" | "danger";

const variantClass: Record<ButtonVariant, string> = {
  primary: "border-2 border-ink bg-ink text-page hover:bg-ink/90",
  secondary: "border-2 border-ink bg-page text-ink hover:bg-ink/5",
  // Rose ink, not the bright accent, so the label stays readable.
  danger: "border-2 border-rose-ink bg-rose-ink text-page hover:bg-rose-ink/90",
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
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 text-lg font-medium disabled:opacity-60",
        variantClass[variant],
        className,
      )}
      {...props}
    />
  );
}
