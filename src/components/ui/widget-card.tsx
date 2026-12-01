import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { toneClasses, type Tone, cx } from "./tones";

/// White text needs a darker fill than the pastel accent. These are the 700
/// shades (violet 700 for lavender) so the label stays readable.
const solidAction: Record<Tone, string> = {
  lavender: "bg-violet-700",
  sky: "bg-sky-700",
  mint: "bg-green-700",
  peach: "bg-orange-700",
  butter: "bg-amber-700",
  rose: "bg-rose-700",
  teal: "bg-teal-700",
};

export function CardAction({ href, tone, children }: { href: string; tone: Tone; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={cx(
        "mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-base font-medium text-balance text-white sm:w-auto",
        solidAction[tone],
      )}
    >
      <span className="min-w-0 break-words">{children}</span>
      <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
    </Link>
  );
}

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
    <section className={cx("min-w-0 overflow-hidden rounded-2xl border border-slate-200 p-4 shadow-sm md:p-5", colors.fill)}>
      <div className={cx("mb-3 h-1.5 rounded-full", colors.accentBg)} aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-2">
        {title ? <h2 className={cx("min-w-0 break-words text-xl font-semibold leading-tight text-balance", colors.ink)}>{title}</h2> : null}
        <div className={cx("min-w-0 break-words text-base leading-normal text-pretty", colors.ink)}>{children}</div>
      </div>
    </section>
  );
}
