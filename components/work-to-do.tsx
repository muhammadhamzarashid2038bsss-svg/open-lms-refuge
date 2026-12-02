"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ListTodo } from "lucide-react";
import type { FileOwner } from "@/lib/device/file-queue";
import { listQueuedFiles } from "@/lib/device/file-queue";
import { HOMEWORK_QUEUE_EVENT } from "@/lib/device/homework-pending";
import {
  WORK_STATUS_LABEL,
  WORK_TO_DO_LIMIT,
  phoneWorkFlags,
  workToDoRows,
  type WorkSource,
  type WorkStatus,
} from "@/lib/lms/work-to-do";
import { Badge } from "@/src/components/ui/badge";
import { WidgetCard } from "@/src/components/ui/widget-card";
import type { Tone } from "@/src/components/ui/tones";

const textLinkClass =
  "inline-flex min-h-11 items-center text-base font-medium underline underline-offset-2 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ink";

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

function NothingToDo() {
  return (
    <div className="flex items-center gap-3 py-1">
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true" className="shrink-0">
        <rect x="7" y="5" width="22" height="26" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M12 14h12M12 19h12M12 24h7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <p className="text-base font-medium">Nothing to do right now</p>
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

  return (
    <WidgetCard tone={tone} title="Work to do" icon={ListTodo}>
      {shown.length === 0 ? (
        <NothingToDo />
      ) : (
        <div className="flex min-w-0 flex-col gap-3">
          <ul className="flex min-w-0 flex-col gap-3">
            {shown.map((row) => (
              <li key={row.id} data-work-row="" data-work-status={row.status} className="flex min-w-0 flex-col gap-1">
                <p className="break-words text-base font-semibold">{row.title}</p>
                <p className="break-words text-base">{row.context}</p>
                <p className="text-base">{row.dueLabel}</p>
                <Badge tone={STATUS_TONE[row.status]}>{WORK_STATUS_LABEL[row.status]}</Badge>
              </li>
            ))}
          </ul>
          <Link className={textLinkClass} href={seeAllHref}>
            See all ({rows.length})
          </Link>
        </div>
      )}
    </WidgetCard>
  );
}
