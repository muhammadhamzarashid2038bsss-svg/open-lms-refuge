"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { NOTICE_ERROR_MS, NOTICE_SUCCESS_MS } from "@/lib/ui/notice-timing";
import { NoticeFrame, noticeHasAction } from "./notice-frame";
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
  result = false,
  fromQuery = false,
}: {
  variant: StatusVariant;
  title: string;
  children: ReactNode;
  // The learner homework strip. It stays one line at every width.
  // A form error or warning does not pass this, and stays large.
  compact?: boolean;
  /// A message after an action. Success waits 5s and an error waits 10s.
  /// Warnings, access notices, and the sync strip do not pass this.
  result?: boolean;
  /// The text came from ?notice=. Dismissing it removes that parameter.
  fromQuery?: boolean;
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
  const blocked = compact || noticeHasAction(children);
  const dismissible = (result || fromQuery) && !blocked;
  const autoMs = result && !blocked && variant === "success" ? NOTICE_SUCCESS_MS : result && !blocked && variant === "error" ? NOTICE_ERROR_MS : null;
  const panel = (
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
        <div className={cx("min-w-0 flex-1", dismissible && "pr-10")}>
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
  if (!dismissible) return panel;
  return (
    <NoticeFrame autoMs={autoMs} fromQuery={fromQuery} watch={`${variant}|${title}|${typeof children === "string" ? children : ""}`}>
      {panel}
    </NoticeFrame>
  );
}
