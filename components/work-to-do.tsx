"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ListTodo } from "lucide-react";
import type { FileOwner } from "@/lib/device/file-queue";
import { listQueuedFiles } from "@/lib/device/file-queue";
import { HOMEWORK_QUEUE_EVENT } from "@/lib/device/homework-pending";
import { phoneWorkFlags, workToDoRows, WORK_TO_DO_LIMIT, type WorkSource, type WorkStatus } from "@/lib/lms/work-to-do";
import { useT } from "@/components/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/messages-en";
import { WidgetCard } from "@/src/components/ui/widget-card";
import { toneClasses, cx, type Tone } from "@/src/components/ui/tones";

const textLinkClass =
  "inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-2 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ink lg:min-h-8";

const STATUS_TONE: Record<WorkStatus, Tone> = {
  todo: "sky",
  // Butter is the amber pastel already used for "waiting to send".
  waiting: "butter",
  overdue: "rose",
};

function parsedNow(nowIso: string): Date {
  const parsed = new Date(nowIso);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

const STATUS_KEY: Record<WorkStatus, MessageKey> = {
  todo: "work.todo",
  waiting: "work.waiting",
  overdue: "work.overdue",
};

function StatusPill({ status }: { status: WorkStatus }) {
  const t = useT();
  const colors = toneClasses[STATUS_TONE[status]];
  return (
    <span className={cx("inline-flex w-fit max-w-full shrink items-center whitespace-normal rounded-full px-2 py-0.5 text-xs font-medium leading-4", colors.fill, colors.ink)}>
      {t(STATUS_KEY[status])}
    </span>
  );
}

function NothingToDo() {
  const t = useT();
  return (
    <div className="flex items-center gap-3 py-1">
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true" className="shrink-0">
        <rect x="7" y="5" width="22" height="26" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M12 14h12M12 19h12M12 24h7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <p className="text-base font-medium">{t("work.empty")}</p>
    </div>
  );
}

export function WorkToDoCard({
  items,
  timeZone,
  nowIso,
  tone = "peach",
  seeAllHref = "/student/homework",
  waitingAssignmentIds,
  owner,
}: {
  items: readonly WorkSource[];
  timeZone: string | null;
  nowIso: string;
  tone?: Tone;
  seeAllHref?: string;
  /// Sample or test data. When this is set, the phone queue is not read.
  waitingAssignmentIds?: readonly string[];
  owner?: FileOwner;
}) {
  const [phone, setPhone] = useState<{ waiting: Set<string>; submitted: Set<string> } | null>(null);
  const centerId = owner?.centerId;
  const userId = owner?.userId;
  const learnerId = owner?.learnerId;
  const readPhone = waitingAssignmentIds === undefined;

  // The server cannot see a file that is still on this phone. IndexedDB is
  // read after paint so the first HTML still matches, then the badge can
  // change to "waiting to send" without a new request.
  useEffect(() => {
    if (!readPhone || !centerId || !userId || !learnerId) return;
    const current = { centerId, userId, learnerId };
    let cancelled = false;
    async function read() {
      const factory = globalThis.indexedDB;
      if (!factory) return;
      const listed = await listQueuedFiles(factory, current);
      if (cancelled || !listed.ok) return;
      setPhone(phoneWorkFlags(listed.files));
    }
    void read();
    const onChange = () => void read();
    window.addEventListener(HOMEWORK_QUEUE_EVENT, onChange);
    return () => {
      cancelled = true;
      window.removeEventListener(HOMEWORK_QUEUE_EVENT, onChange);
    };
  }, [centerId, learnerId, readPhone, userId]);

  const waiting = new Set(waitingAssignmentIds ?? phone?.waiting ?? []);
  const localSubmitted = waitingAssignmentIds ? new Set<string>() : (phone?.submitted ?? new Set<string>());
  const rows = workToDoRows(items, waiting, localSubmitted, parsedNow(nowIso), timeZone);
  const shown = rows.slice(0, WORK_TO_DO_LIMIT);
  const t = useT();

  return (
    <WidgetCard compact tone={tone} title={t("work.title")} icon={ListTodo}>
      {shown.length === 0 ? (
        <NothingToDo />
      ) : (
        <div className="flex min-w-0 flex-col gap-1">
          <ul className="flex min-w-0 flex-col gap-1">
            {shown.map((row) => {
              const undated = row.dueLabel === "No due date";
              return (
                <li key={row.id} data-work-row="" data-work-status={row.status} className="flex h-11 min-w-0 flex-col justify-center">
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="min-w-0 flex-1 truncate text-base font-semibold leading-5">{row.title}</p>
                    <StatusPill status={row.status} />
                  </div>
                  <p className="flex min-w-0 gap-1 text-xs leading-4 text-muted">
                    <span className="min-w-0 truncate" title={row.context}>
                      {row.context}
                    </span>
                    {undated ? <span className="sr-only">{t("work.noDue")}</span> : <span className="shrink-0">· {row.dueLabel}</span>}
                  </p>
                </li>
              );
            })}
          </ul>
          <Link className={textLinkClass} href={seeAllHref}>
            {t("work.seeAll", { count: rows.length })}
          </Link>
        </div>
      )}
    </WidgetCard>
  );
}
