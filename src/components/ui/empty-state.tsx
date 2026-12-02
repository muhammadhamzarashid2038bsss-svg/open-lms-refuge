import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { EmptyIllustration } from "./empty-illustration";
import { cx } from "./tones";

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col items-start gap-3 rounded-xl border border-ink/15 bg-page px-4 py-6", className)}>
      {Icon ? <Icon aria-hidden="true" className="size-8 text-muted" /> : <EmptyIllustration />}
      <h2 className="break-words text-xl font-semibold text-ink">{title}</h2>
      <div className="max-w-prose break-words text-lg leading-7 text-muted">{children}</div>
      {action}
    </div>
  );
}
