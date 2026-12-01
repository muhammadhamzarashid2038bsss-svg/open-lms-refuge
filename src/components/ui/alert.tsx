"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { STATUS_TONE, toneClasses, type StatusVariant, cx } from "./tones";

const ICONS: Record<StatusVariant, LucideIcon> = {
  error: CircleAlert,
  warning: TriangleAlert,
  success: CircleCheck,
  info: Info,
};

export function Alert({
  variant,
  title,
  children,
}: {
  variant: StatusVariant;
  title: string;
  children: ReactNode;
}) {
  const colors = toneClasses[STATUS_TONE[variant]];
  const Icon = ICONS[variant];
  const panelRef = useRef<HTMLDivElement>(null);
  const text = typeof children === "string" ? children : title;
  // A shared phone is short. An error under the form is easy to miss, so the
  // page moves to it and the keyboard lands there.
  useEffect(() => {
    if (variant !== "error") return;
    const node = panelRef.current;
    if (!node) return;
    node.scrollIntoView?.({ block: "nearest" });
    node.focus();
  }, [variant, title, text]);
  return (
    <div
      ref={panelRef}
      role={variant === "error" ? "alert" : "status"}
      tabIndex={variant === "error" ? -1 : undefined}
      className={cx("flex overflow-hidden rounded-lg border outline-none", colors.fill, colors.border)}
    >
      <span className={cx("w-1.5 shrink-0", colors.accentBg)} aria-hidden="true" />
      <div className="flex min-w-0 items-start gap-3 px-3 py-3">
        <Icon aria-hidden="true" className={cx("mt-0.5 size-6 shrink-0", colors.accentText)} />
        <div className="min-w-0">
          <p className={cx("text-lg font-semibold leading-6", colors.ink)}>{title}</p>
          <div className={cx("break-words text-lg leading-7", colors.ink)}>{children}</div>
        </div>
      </div>
    </div>
  );
}
