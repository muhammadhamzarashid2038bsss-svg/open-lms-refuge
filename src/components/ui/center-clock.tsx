"use client";

import { useEffect, useState } from "react";

function formatClock(timeZone: string): string {
  const now = new Date();
  const time = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).format(now);
  const date = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    timeZone,
  }).format(now);
  const zone =
    new Intl.DateTimeFormat(undefined, { timeZone, timeZoneName: "short" })
      .formatToParts(now)
      .find((part) => part.type === "timeZoneName")?.value ?? "";
  return `${time} ${zone} · ${date}`;
}

/// Renders nothing on the server. A clock in the first HTML would not match
/// the phone's minute, and the page would warn about a hydration mismatch.
export function CenterClock({ timeZone, compact = false }: { timeZone?: string | null; compact?: boolean }) {
  const [label, setLabel] = useState<string | null>(null);

  useEffect(() => {
    const zone = (() => {
      if (timeZone) {
        try {
          formatClock(timeZone);
          return timeZone;
        } catch {
          return Intl.DateTimeFormat().resolvedOptions().timeZone;
        }
      }
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    })();
    const paint = () => setLabel(formatClock(zone));
    paint();
    const id = window.setInterval(paint, 60_000);
    return () => window.clearInterval(id);
  }, [timeZone]);

  if (!label) return null;
  return (
    <p className={compact ? "shrink-0 text-xs leading-none text-muted" : "px-3 text-sm leading-5 text-muted"}>
      <time dateTime={label}>{label}</time>
    </p>
  );
}
