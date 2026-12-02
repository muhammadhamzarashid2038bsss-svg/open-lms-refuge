"use client";

import { useEffect, useState } from "react";
import type { RoleName } from "@/lib/auth/permissions";
import { ROLE_TONE, toneClasses, cx } from "./tones";

function zoneOrDevice(timeZone: string | null | undefined): string | undefined {
  if (!timeZone) return undefined;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone }).format(new Date());
    return timeZone;
  } catch {
    return undefined;
  }
}

function clockParts(now: Date, timeZone: string | undefined): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
    timeZone,
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  return { hour: value("hour"), minute: value("minute") };
}

function readouts(now: Date, timeZone: string | undefined): { hhmm: string; when: string; spoken: string } {
  const { hour, minute } = clockParts(now, timeZone);
  const hhmm = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  const date = new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone,
  }).format(now);
  const abbr =
    new Intl.DateTimeFormat(undefined, { timeZone, timeZoneName: "short" })
      .formatToParts(now)
      .find((part) => part.type === "timeZoneName")?.value ?? "";
  const spoken = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZoneName: "long",
    timeZone,
  }).format(now);
  return { hhmm, when: abbr ? `${date} · ${abbr}` : date, spoken };
}

/// 12 ticks. The four cardinal marks are longer so the face can be read at a glance.
const TICKS = Array.from({ length: 12 }, (_, index) => {
  const cardinal = index % 3 === 0;
  const radians = (index * 30 * Math.PI) / 180;
  const outer = 46;
  const inner = cardinal ? 36 : 41;
  return {
    x1: 50 + inner * Math.sin(radians),
    y1: 50 - inner * Math.cos(radians),
    x2: 50 + outer * Math.sin(radians),
    y2: 50 - outer * Math.cos(radians),
    width: cardinal ? 2.4 : 1.4,
  };
});

function handEnd(degrees: number, length: number): { x: number; y: number } {
  const radians = (degrees * Math.PI) / 180;
  return { x: 50 + length * Math.sin(radians), y: 50 - length * Math.cos(radians) };
}

function AnalogFace({
  hour,
  minute,
  spoken,
  handClass,
  sizeClass,
}: {
  hour: number;
  minute: number;
  spoken: string;
  handClass: string;
  sizeClass: string;
}) {
  const hourHand = handEnd((hour % 12) * 30 + minute * 0.5, 22);
  const minuteHand = handEnd(minute * 6, 34);
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={spoken} className={cx(sizeClass, handClass)}>
      <circle cx="50" cy="50" r="47" className="fill-sky-100 stroke-slate-300" strokeWidth="2" />
      {TICKS.map((tick) => (
        <line
          key={`${tick.x2}-${tick.y2}`}
          x1={tick.x1}
          y1={tick.y1}
          x2={tick.x2}
          y2={tick.y2}
          className="stroke-slate-400"
          strokeWidth={tick.width}
          strokeLinecap="round"
        />
      ))}
      <line x1="50" y1="50" x2={hourHand.x} y2={hourHand.y} stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <line x1="50" y1="50" x2={minuteHand.x} y2={minuteHand.y} stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="50" cy="50" r="2.4" fill="currentColor" />
    </svg>
  );
}

/// The face is blank until the phone's clock is read. Painting a time in the
/// first HTML would not match the next minute, and that mismatch breaks hydration.
export function CenterClock({
  timeZone,
  role,
  variant,
}: {
  timeZone?: string | null;
  role: RoleName;
  variant: "sidebar" | "drawer" | "bar";
}) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    let interval = 0;
    const update = () => setNow(new Date());
    update();
    const timeout = window.setTimeout(() => {
      update();
      interval = window.setInterval(update, 60_000);
    }, 60_000 - (Date.now() % 60_000));
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, [timeZone]);

  const zone = zoneOrDevice(timeZone);
  const handClass = toneClasses[ROLE_TONE[role]].accentText;
  const painted = now ? readouts(now, zone) : null;
  const face = now ? clockParts(now, zone) : null;

  if (variant === "bar") {
    return (
      <p className="min-w-0 truncate text-sm font-semibold tabular-nums leading-tight text-ink">
        {painted ? painted.hhmm : <span className="invisible">00:00</span>}
      </p>
    );
  }

  const sizeClass = variant === "drawer" ? "size-24" : "size-28";
  return (
    <div className="flex flex-col items-center gap-2">
      {face && painted ? (
        <AnalogFace hour={face.hour} minute={face.minute} spoken={painted.spoken} handClass={handClass} sizeClass={sizeClass} />
      ) : (
        <div className={cx(sizeClass, "rounded-full bg-sky-100 ring-1 ring-slate-300")} aria-hidden="true" />
      )}
      <div className="text-center">
        <p className={cx("text-lg font-semibold tabular-nums leading-tight", painted ? "text-ink" : "invisible")}>
          {painted?.hhmm ?? "00:00"}
        </p>
        <p className={cx("text-sm leading-tight text-slate-600", painted ? "" : "invisible")}>{painted?.when ?? "Tue, Dec 1 · UTC"}</p>
      </div>
    </div>
  );
}
