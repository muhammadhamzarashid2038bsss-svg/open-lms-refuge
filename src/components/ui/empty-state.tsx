import type { ReactNode } from "react";
import { Inbox, type LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon = Inbox,
  title,
  children,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-ink/15 bg-page px-4 py-6">
      <Icon aria-hidden="true" className="size-8 text-muted" />
      <h2 className="break-words text-xl font-semibold text-ink">{title}</h2>
      <div className="max-w-prose break-words text-lg leading-7 text-muted">{children}</div>
      {action}
    </div>
  );
}
