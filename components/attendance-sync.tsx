"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import {
  explainSyncCode,
  readAttendanceSyncSnapshot,
  runAttendanceSync,
  shouldRefreshAttendanceHistory,
  type SyncReport,
} from "@/lib/sync/run";
import { ATTENDANCE_SAVED_EVENT, ATTENDANCE_SYNC_EVENT, bindAttendanceSync } from "@/lib/sync/trigger";
import { syncStripCompact } from "@/src/components/ui/sync-strip";

function formatWhen(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function countSentence(waiting: number | null): string {
  return waiting === null ? "Attendance waiting to send: checking." : `Attendance waiting to send: ${waiting}.`;
}

/// A quiet queue used to print the count twice. Those two cases are one short line.
/// A refusal, a retry, or a lost server keeps the longer sentence.
function syncHeadline(report: SyncReport | null, syncing: boolean, waiting: number | null, rejected: number): string {
  const lead = syncing
    ? "Checking the server and sending attendance."
    : (report?.message ?? "Checking attendance saved on this phone.");
  const calm =
    !syncing &&
    report !== null &&
    rejected === 0 &&
    report.retrying === 0 &&
    (report.status === "waiting" || report.status === "sent");
  if (calm && waiting === 0) return "All attendance sent · 0 waiting";
  if (calm && waiting !== null && waiting > 0) return `${waiting} waiting to send`;
  const text = lead.toLowerCase();
  const repeats =
    (waiting === 0 && text.includes("no attendance is waiting to send")) ||
    (waiting !== null && waiting > 0 && text.includes("waiting to send"));
  if (repeats) return lead;
  return `${lead} ${countSentence(waiting)}`;
}

export function AttendanceSyncPanel({
  report,
  syncing,
  onSync,
}: {
  report: SyncReport | null;
  syncing: boolean;
  onSync: () => void;
}) {
  const lastSent = formatWhen(report?.lastSuccessAt ?? null);
  const codes = new Map<string, number>();
  for (const rejection of report?.rejections ?? []) {
    codes.set(rejection.code, (codes.get(rejection.code) ?? 0) + 1);
  }
  const waiting = report?.waiting ?? null;
  const rejected = report?.rejected ?? 0;
  const problem = rejected > 0;
  const waitingSome = Boolean(waiting && waiting > 0);
  const tone = problem
    ? "border-rose-accent bg-rose-fill text-rose-ink"
    : waitingSome
      ? "border-butter-accent bg-butter-fill text-butter-ink"
      : "border-mint-accent bg-mint-fill text-mint-ink";
  const StatusIcon = problem ? CircleAlert : waitingSome ? TriangleAlert : CircleCheck;
  const headline = syncHeadline(report, syncing, waiting, rejected);
  return (
    <section
      aria-busy={syncing}
      className={`flex min-w-0 flex-col gap-2 border shadow-sm ${syncStripCompact.radius} ${syncStripCompact.pad} md:rounded-2xl md:px-4 md:py-2.5 ${tone}`}
    >
      <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 md:flex md:flex-wrap">
        <StatusIcon aria-hidden="true" className={`${syncStripCompact.icon} shrink-0 md:size-5`} />
        <div className="min-w-0">
          <h2 className="sr-only">Attendance sync</h2>
          <p aria-live="polite" className={`max-w-none ${syncStripCompact.message} md:text-base md:font-normal md:leading-normal`}>
            {headline}
          </p>
          {lastSent ? (
            <p className={`max-w-none ${syncStripCompact.secondary} text-muted md:text-sm md:leading-normal md:text-slate-600`}>
              Last attendance confirmed by the server: {lastSent}.
            </p>
          ) : null}
        </div>
        <button
          className={`inline-flex ${syncStripCompact.button} shrink-0 items-center justify-center rounded-lg border border-ink bg-ink font-medium text-balance text-page focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ink disabled:opacity-60 md:h-auto md:min-h-11 md:px-4 md:py-2.5 md:text-base`}
          type="button"
          onClick={onSync}
          disabled={syncing}
        >
          Sync now
        </button>
      </div>
      {rejected > 0 ? <p className="text-sm leading-normal">Attendance refused by the server: {rejected}.</p> : null}
      {report && report.retrying > 0 ? <p className="text-sm leading-normal">Attendance waiting to try again: {report.retrying}.</p> : null}
      {codes.size > 0 ? (
        <ul className="flex flex-col gap-1 text-sm leading-normal">
          {[...codes.entries()].map(([code, count]) => (
            <li key={code}>
              {count} refused ({code}). {explainSyncCode(code)}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function AttendanceSync({ userId, centerId }: { userId: string; centerId: string }) {
  const router = useRouter();
  const [report, setReport] = useState<SyncReport | null>(null);
  const [syncing, setSyncing] = useState(false);
  const manual = useRef<(() => void) | null>(null);

  // The listener follows this account and the current page router. A confirmed
  // send refreshes through that router. The listener restarts only when one of
  // those changes, so an ordinary re-render does not send twice.
  useEffect(() => {
    let active = true;
    // A later read wins. A sync run that started before Save must not paint
    // zero over the mark that was just stored.
    let ticket = 0;
    const account = { userId, centerId };
    const publishSnapshot = async () => {
      const mine = ++ticket;
      const fresh = await readAttendanceSyncSnapshot({ factory: indexedDB, account });
      if (!active || mine !== ticket) return;
      setReport(fresh);
    };
    const controls = bindAttendanceSync({
      subscribeOnline: (listener) => {
        window.addEventListener("online", listener);
        return () => window.removeEventListener("online", listener);
      },
      schedule: (delayMs, fire) => {
        const id = window.setTimeout(fire, delayMs);
        return () => window.clearTimeout(id);
      },
      run: async (mode) => {
        if (active) setSyncing(true);
        const next = await runAttendanceSync({ factory: indexedDB, account, mode });
        if (!active) return next;
        if (shouldRefreshAttendanceHistory(next)) router.refresh();
        // A failure must stay on screen. A waiting or sent result is recounted
        // so a save that landed during the run is not shown as zero.
        if (next.status === "sent" || next.status === "waiting") await publishSnapshot();
        else setReport(next);
        setSyncing(false);
        window.dispatchEvent(new Event(ATTENDANCE_SYNC_EVENT));
        return next;
      },
    });
    const onSaved = () => {
      void publishSnapshot();
    };
    window.addEventListener(ATTENDANCE_SAVED_EVENT, onSaved);
    manual.current = controls.manual;
    controls.load();
    return () => {
      active = false;
      manual.current = null;
      window.removeEventListener(ATTENDANCE_SAVED_EVENT, onSaved);
      controls.stop();
    };
  }, [centerId, userId, router]);

  return <AttendanceSyncPanel report={report} syncing={syncing} onSync={() => manual.current?.()} />;
}
