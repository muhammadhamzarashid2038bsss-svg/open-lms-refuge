import type { ReactNode } from "react";
import { STATUS_TONE, toneClasses, type StatusVariant, type Tone, cx } from "./tones";

export function Badge({
  children,
  tone,
  variant,
}: {
  children: ReactNode;
  tone?: Tone;
  variant?: StatusVariant;
}) {
  const resolved = tone ?? (variant ? STATUS_TONE[variant] : "sky");
  const colors = toneClasses[resolved];
  return (
    <span
      className={cx(
        "inline-flex max-w-full items-center break-words rounded-full border px-3 py-1 text-base font-semibold leading-5",
        colors.fill,
        colors.ink,
        colors.border,
      )}
    >
      {children}
    </span>
  );
}
