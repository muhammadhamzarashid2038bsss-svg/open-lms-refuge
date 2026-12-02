import { Children, isValidElement, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { toneClasses, type Tone, cx } from "./tones";

/// White text needs a darker fill than the pastel accent. These are the
/// 700-step colors (violet 600 is already dark enough for lavender).
const actionClass: Record<Tone, string> = {
  lavender: "bg-violet-700",
  sky: "bg-sky-700",
  mint: "bg-green-700",
  peach: "bg-orange-700",
  butter: "bg-amber-700",
  rose: "bg-rose-700",
  teal: "bg-teal-700",
};

export function WidgetLink({ href, tone, children }: { href: string; tone: Tone; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={cx(
        "inline-flex min-h-11 w-auto items-center justify-center gap-2 self-start rounded-lg px-4 py-2.5 text-base font-medium text-balance text-white",
        actionClass[tone],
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
  icon: Icon,
  children,
}: {
  tone: Tone;
  title?: string;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  const colors = toneClasses[tone];
  const items = Children.toArray(children);
  const actions = items.filter((item) => isValidElement(item) && item.type === WidgetLink);
  const text = items.filter((item) => !(isValidElement(item) && item.type === WidgetLink));
  return (
    <section className={cx("flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 p-4 shadow-sm md:p-5", colors.fill)}>
      <div className="flex min-w-0 flex-col gap-2">
        {title ? (
          <h2 className={cx("flex min-w-0 items-start gap-2 text-xl font-semibold leading-tight text-balance", colors.ink)}>
            {Icon ? <Icon aria-hidden="true" className={cx("mt-0.5 size-5 shrink-0", colors.accentText)} /> : null}
            <span className="min-w-0 break-words">{title}</span>
          </h2>
        ) : null}
        <div className={cx("min-w-0 break-words text-base leading-normal text-pretty", colors.ink)}>{text}</div>
      </div>
      {actions.length > 0 ? <div className="mt-auto flex flex-col items-start pt-5">{actions}</div> : null}
    </section>
  );
}
