import { Children, isValidElement, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { toneClasses, type Tone, cx } from "./tones";

// "plain" is the quiet utility card: white surface, soft border, no pastel.
export type WidgetTone = Tone | "plain";

export function WidgetLink({ href, tone, children }: { href: string; tone: WidgetTone; children: ReactNode }) {
  const className = cx(
    "inline-flex min-h-11 w-auto items-center justify-center gap-2 self-start rounded-lg px-4 py-2.5 text-base font-medium text-balance",
    tone === "plain" ? "bg-ink text-page" : cx("text-on-accent", toneClasses[tone].solid),
  );
  // A hash stays on this page, so a normal link can scroll to the card and
  // keep a week query. A route link opens that page. The menu uses the same
  // addresses when the card is the whole destination.
  const body = (
    <>
      <span className="min-w-0 break-words">{children}</span>
      <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
    </>
  );
  if (href.startsWith("#")) {
    return (
      <a href={href} className={className}>
        {body}
      </a>
    );
  }
  return (
    <Link href={href} scroll={!href.includes("#")} className={className}>
      {body}
    </Link>
  );
}

export function WidgetCard({
  tone,
  title,
  icon: Icon,
  children,
  compact = false,
}: {
  tone: WidgetTone;
  title?: string;
  icon?: LucideIcon;
  children: ReactNode;
  /// Home work list. Padding stays p-4 so three rows fit in about 240px.
  compact?: boolean;
}) {
  const plain = tone === "plain";
  const colors = plain ? null : toneClasses[tone];
  const items = Children.toArray(children);
  const actions = items.filter((item) => isValidElement(item) && item.type === WidgetLink);
  const text = items.filter((item) => !(isValidElement(item) && item.type === WidgetLink));
  return (
    <section
      className={cx(
        "flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border shadow-sm",
        compact ? "p-4" : "p-4 md:p-5",
        plain ? "border-line bg-card" : cx("border-line", colors?.fill),
      )}
    >
      <div className={cx("flex min-w-0 flex-col", compact ? "gap-1" : "flex-1 gap-2")}>
        {title ? (
          <h2 className={cx("flex min-w-0 items-start gap-2 font-semibold leading-tight text-balance", compact ? "text-lg" : "text-xl", plain ? "text-ink" : colors?.ink)}>
            {Icon ? (
              <Icon aria-hidden="true" className={cx("mt-0.5 size-5 shrink-0", plain ? "text-muted" : colors?.accentText)} />
            ) : null}
            <span className="min-w-0 break-words">{title}</span>
          </h2>
        ) : null}
        <div className={cx("flex min-w-0 flex-1 flex-col break-words text-base leading-normal text-pretty", plain ? "text-ink" : colors?.ink)}>
          {text}
        </div>
      </div>
      {actions.length > 0 ? <div className="mt-auto flex flex-col items-start pt-5">{actions}</div> : null}
    </section>
  );
}
