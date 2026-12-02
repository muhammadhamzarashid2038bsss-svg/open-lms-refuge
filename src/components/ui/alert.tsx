"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { syncStripCompact } from "./sync-strip";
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
  compact = false,
}: {
  variant: StatusVariant;
  title: string;
  children: ReactNode;
  // The learner homework strip. It stays one line at every width.
  // A form error or warning does not pass this, and stays large.
  compact?: boolean;
}) {
  const colors = toneClasses[STATUS_TONE[variant]];
  const Icon = ICONS[variant];
  const panelRef = useRef<HTMLDivElement>(null);
  const text = typeof children === "string" ? children : title;
  const message = typeof children === "string" ? children.trim() : children;
  const showJoin = compact && title.trim() !== "" && message !== null && message !== undefined && message !== false && message !== "";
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
      className={cx(
        "flex overflow-hidden border outline-none",
        colors.fill,
        colors.border,
        compact ? syncStripCompact.radius : "rounded-lg",
      )}
    >
      <span className={cx("w-1.5 shrink-0", colors.accentBg)} aria-hidden="true" />
      <div
        className={cx(
          "flex min-w-0 flex-1 px-3",
          compact ? "items-center gap-2 py-2" : "items-start gap-3 py-3",
        )}
      >
        <Icon
          aria-hidden="true"
          className={cx("shrink-0", colors.accentText, compact ? syncStripCompact.icon : "mt-0.5 size-6")}
        />
        <div className="min-w-0 flex-1">
          <p
            className={cx(
              "font-semibold",
              colors.ink,
              compact ? "text-sm leading-snug" : "text-lg leading-6",
            )}
          >
            {/* The dot is decoration. The title and the sentence are already read aloud.
                nowrap keeps "Sent ·" together when the sentence wraps on a narrow phone.
                The learner strip stays this one line on a wide screen too, so it does
                not grow taller than the attendance strip. */}
            {compact ? (
              <span className="whitespace-nowrap">
                {title}
                {showJoin ? (
                  <span aria-hidden="true">
                    {" · "}
                  </span>
                ) : null}
              </span>
            ) : (
              title
            )}
            {compact ? (
              <span className="font-semibold">{children}</span>
            ) : null}
          </p>
          {compact ? null : (
            <div className={cx("break-words text-lg leading-7", colors.ink)}>{children}</div>
          )}
        </div>
      </div>
    </div>
  );
}
