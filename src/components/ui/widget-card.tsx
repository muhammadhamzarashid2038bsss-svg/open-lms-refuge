import type { ReactNode } from "react";
import { toneClasses, type Tone, cx } from "./tones";

export function WidgetCard({
  tone,
  title,
  children,
}: {
  tone: Tone;
  title?: string;
  children: ReactNode;
}) {
  const colors = toneClasses[tone];
  return (
    <section className={cx("overflow-hidden rounded-xl border", colors.fill, colors.border)}>
      <div className={cx("h-1.5", colors.accentBg)} aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-2 p-4">
        {title ? <h2 className={cx("break-words text-xl font-semibold leading-tight", colors.ink)}>{title}</h2> : null}
        <div className={cx("min-w-0 break-words text-lg leading-7", colors.ink)}>{children}</div>
      </div>
    </section>
  );
}
