"use client";

import { useEffect, useRef, useState } from "react";
import type { LearnerHomeworkItem } from "@/lib/data/learner-homework";
import { codecOrUnavailable } from "@/lib/device/browser-image";
import { browserStorageProbe } from "@/lib/device/storage-readiness";
import { sha256Hex } from "@/lib/device/sha256";
import { listQueuedFiles, queueHomeworkFile, removeQueuedHomeworkFile, type FileQueueRecord } from "@/lib/device/file-queue";
import { browserFileUploader, sendPendingSubmissions, type UploadProgress } from "@/lib/device/file-upload";
import { HOMEWORK_QUEUE_EVENT } from "@/lib/device/homework-pending";
import { fileStatusLabel } from "@/lib/lms/gradebook";
import { formatFileSize, prepareStoredFile } from "@/lib/lms/photo-prepare";
import { buttonClass } from "./ui";

type Notice = { tone: "ok" | "error"; text: string };

function assignmentFiles(files: readonly FileQueueRecord[], assignmentId: string): { pending?: FileQueueRecord; submitted?: FileQueueRecord } {
  const matches = files.filter((file) => file.assignmentId === assignmentId);
  return {
    pending: matches.find((file) => file.status !== "submitted"),
    submitted: matches.find((file) => file.status === "submitted"),
  };
}

function localFile(files: readonly FileQueueRecord[], assignmentId: string): FileQueueRecord | undefined {
  const found = assignmentFiles(files, assignmentId);
  return found.pending ?? found.submitted;
}

/// The batch reply is one sentence. A task is confirmed only when its own
/// waiting row is now submitted. An older submitted row does not clear a
/// message about a file that was not sent.
function confirmedThisSend(before: readonly FileQueueRecord[], after: readonly FileQueueRecord[]): Set<string> {
  const afterByClient = new Map(after.map((file) => [file.clientSubmissionId, file]));
  const confirmed = new Set<string>();
  for (const assignmentId of new Set(before.map((file) => file.assignmentId))) {
    const active = localFile(before, assignmentId);
    if (!active || active.status === "submitted") continue;
    const next = afterByClient.get(active.clientSubmissionId);
    if (next?.status === "submitted" && next.assignmentId === assignmentId) confirmed.add(assignmentId);
  }
  return confirmed;
}

/// Progress events do not name a file. Only one queue row marked uploading
/// identifies the task. Waiting for confirmation is not that row.
function activeUploadAssignment(queue: readonly FileQueueRecord[]): string | null {
  const assignments = new Set<string>();
  for (const file of queue) {
    if (file.status === "uploading") assignments.add(file.assignmentId);
  }
  if (assignments.size !== 1) return null;
  return [...assignments][0] ?? null;
}

function isSending(file: FileQueueRecord): boolean {
  return file.status === "uploading" || file.status === "awaiting_confirmation";
}

function isRemovable(file: FileQueueRecord): boolean {
  return file.status === "queued" || file.status === "failed";
}

function localStatus(file: FileQueueRecord | undefined, server: LearnerHomeworkItem["serverStatus"]): string {
  if (file && file.status !== "submitted") {
    if (file.status === "queued") return fileStatusLabel("waiting");
    if (file.status === "failed") return fileStatusLabel("failed");
    return fileStatusLabel("uploading");
  }
  if (file?.status === "submitted" || server === "submitted") return fileStatusLabel("submitted");
  return fileStatusLabel(server);
}

function fileSummary(file: FileQueueRecord): string {
  return `${file.displayFilename} · ${formatFileSize(file.byteSize)} · ${file.mimeType}`;
}

// The file chooser's own button is min-h-12, rounded-lg, and text-lg.
// Remove matches that size, but stays outlined and only as wide as its label
// so it does not look like a second form field on a narrow phone.
const compactRemoveClass =
  "inline-flex min-h-12 shrink-0 items-center justify-center rounded-lg border-2 border-zinc-950 bg-white px-4 text-lg font-medium text-zinc-950 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-zinc-950 disabled:opacity-60";

function PendingFileRow({ file, busy, onRemove }: { file: FileQueueRecord; busy: boolean; onRemove: (file: FileQueueRecord) => void }) {
  const [confirming, setConfirming] = useState(false);
  const questionRef = useRef<HTMLParagraphElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const returnFocusToOpener = useRef(false);
  const questionId = `remove-${file.clientSubmissionId}`;

  useEffect(() => {
    if (confirming) questionRef.current?.focus();
  }, [confirming]);

  useEffect(() => {
    if (confirming || !returnFocusToOpener.current) return;
    returnFocusToOpener.current = false;
    if (!openerRef.current?.isConnected) return;
    openerRef.current.focus();
  }, [confirming]);

  function cancel() {
    if (busy) return;
    returnFocusToOpener.current = true;
    setConfirming(false);
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex max-w-full flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="min-w-0 flex-1 break-words text-base text-zinc-700">{fileSummary(file)}</p>
        {isRemovable(file) && !confirming ? (
          <button
            ref={openerRef}
            className={compactRemoveClass}
            type="button"
            disabled={busy}
            aria-label={`Remove ${file.displayFilename}`}
            onClick={() => setConfirming(true)}
          >
            Remove file
          </button>
        ) : null}
      </div>
      {confirming ? (
        <div
          role="group"
          aria-labelledby={questionId}
          className="flex flex-col gap-2 rounded-lg border-2 border-zinc-950 p-3"
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.stopPropagation();
            cancel();
          }}
        >
          <p
            id={questionId}
            ref={questionRef}
            tabIndex={-1}
            className="text-lg font-medium focus:outline focus:outline-[3px] focus:outline-offset-[3px] focus:outline-zinc-950"
          >
            Remove this file from this phone? It will not be sent.
          </p>
          <div className="flex flex-wrap gap-2">
            <button className={compactRemoveClass} type="button" disabled={busy} onClick={cancel}>
              Cancel
            </button>
            <button className={compactRemoveClass} type="button" disabled={busy} aria-label={`Remove ${file.displayFilename}`} onClick={() => onRemove(file)}>
              Remove file
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function LearnerHomework({
  centerId,
  userId,
  learnerId,
  assignments,
  initialFiles,
}: {
  centerId: string;
  userId: string;
  learnerId: string;
  assignments: LearnerHomeworkItem[];
  /// Already-read phone files. The page does not pass this. Tests do.
  initialFiles?: FileQueueRecord[];
}) {
  const owner = { centerId, userId, learnerId };
  const [files, setFiles] = useState<FileQueueRecord[]>(initialFiles ?? []);
  // Results stay on the task that produced them. A message above the whole
  // list is easy to miss when the learner is working on a later task.
  const [taskNotice, setTaskNotice] = useState<Record<string, Notice>>({});
  const [sendNotice, setSendNotice] = useState<Notice | null>(null);
  const [sendLive, setSendLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);

  function remember(assignmentId: string, tone: Notice["tone"], text: string) {
    setTaskNotice((previous) => ({ ...previous, [assignmentId]: { tone, text } }));
  }

  async function refresh() {
    const factory = globalThis.indexedDB;
    if (!factory) return;
    const listed = await listQueuedFiles(factory, owner);
    if (listed.ok) {
      setFiles(listed.files);
      window.dispatchEvent(new Event(HOMEWORK_QUEUE_EVENT));
    }
  }

  useEffect(() => {
    if (initialFiles) return;
    const factory = globalThis.indexedDB;
    if (!factory) return;
    let active = true;
    void listQueuedFiles(factory, { centerId, userId, learnerId }).then((listed) => {
      if (active && listed.ok) {
        setFiles(listed.files);
        window.dispatchEvent(new Event(HOMEWORK_QUEUE_EVENT));
      }
    });
    return () => {
      active = false;
    };
  }, [centerId, initialFiles, userId, learnerId]);

  function dropLocalFile(clientSubmissionId: string, assignmentId: string) {
    setFiles((previous) => previous.filter((item) => item.clientSubmissionId !== clientSubmissionId));
    setTaskNotice((previous) => {
      const next = { ...previous };
      delete next[assignmentId];
      return next;
    });
    window.dispatchEvent(new Event(HOMEWORK_QUEUE_EVENT));
  }

  async function choose(assignment: LearnerHomeworkItem, list: FileList | null) {
    const selected = list?.[0];
    // Cancelling the picker leaves the current file on the card.
    if (!selected) return;
    const factory = globalThis.indexedDB;
    if (!factory) {
      remember(assignment.id, "error", "This phone cannot keep that file.");
      return;
    }
    const current = localFile(files, assignment.id);
    if (current && isSending(current)) {
      remember(assignment.id, "error", "This file is already being sent.");
      return;
    }
    setBusy(true);
    try {
      // A newly chosen file replaces the unsent one before it is checked.
      // An invalid replacement must not leave the old file queued.
      if (current && isRemovable(current)) {
        const removed = await removeQueuedHomeworkFile(factory, owner, current.clientSubmissionId);
        if (!removed.ok) {
          remember(assignment.id, "error", removed.message);
          return;
        }
        dropLocalFile(current.clientSubmissionId, assignment.id);
      }
      const bytes = new Uint8Array(await selected.arrayBuffer());
      const prepared = await prepareStoredFile({ filename: selected.name, bytes }, codecOrUnavailable());
      if (!prepared.ok) {
        remember(assignment.id, "error", prepared.message);
        await refresh();
        return;
      }
      const checksumSha256 = await sha256Hex(prepared.bytes);
      const saved = await queueHomeworkFile(
        factory,
        owner,
        {
          assignmentId: assignment.id,
          sectionId: assignment.sectionId,
          displayFilename: prepared.filename,
          mimeType: prepared.mimeType,
          checksumSha256,
          bytes: prepared.bytes,
        },
        browserStorageProbe(),
      );
      remember(assignment.id, saved.ok ? "ok" : "error", saved.ok && prepared.note ? `${saved.message} ${prepared.note}` : saved.message);
      await refresh();
    } catch {
      remember(assignment.id, "error", "This file could not be read. It was not saved.");
    } finally {
      setBusy(false);
    }
  }

  async function removeFile(file: FileQueueRecord) {
    if (!isRemovable(file)) return;
    const factory = globalThis.indexedDB;
    if (!factory) return;
    setBusy(true);
    try {
      const removed = await removeQueuedHomeworkFile(factory, owner, file.clientSubmissionId);
      if (!removed.ok) {
        remember(file.assignmentId, "error", removed.message);
        return;
      }
      dropLocalFile(file.clientSubmissionId, file.assignmentId);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const factory = globalThis.indexedDB;
    if (!factory) return;
    setBusy(true);
    setProgress(null);
    const beforeSend = files;
    try {
      let sawProgress = false;
      const result = await sendPendingSubmissions(factory, owner, {
        ...browserFileUploader(),
        put: (url, blob, contentType, onProgress) =>
          browserFileUploader().put(url, blob, contentType, (loaded, total) => {
            onProgress(loaded, total);
            setProgress({ clientSubmissionId: "", loaded, total });
            // The queue row is already marked uploading. Read it once so that
            // task can show Uploading while this transfer is moving.
            if (!sawProgress) {
              sawProgress = true;
              void refresh();
            }
          }),
      });
      const listed = await listQueuedFiles(factory, owner);
      const failedHere = listed.ok ? listed.files.filter((file) => file.status === "failed" && file.lastError) : [];
      setSendNotice({ tone: result.ok ? "ok" : "error", text: result.message });
      // A failed file already has its own sentence. Do not also announce the
      // same batch sentence. Announce the batch sentence when no file has one.
      setSendLive(result.ok || failedHere.length === 0);
      if (listed.ok) {
        const confirmed = confirmedThisSend(beforeSend, listed.files);
        setFiles(listed.files);
        setTaskNotice((previous) => {
          const next = { ...previous };
          for (const assignmentId of confirmed) delete next[assignmentId];
          for (const file of failedHere) {
            if (!file.lastError || confirmed.has(file.assignmentId)) continue;
            next[file.assignmentId] = { tone: "error", text: file.lastError };
          }
          return next;
        });
        window.dispatchEvent(new Event(HOMEWORK_QUEUE_EVENT));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-lg leading-7">
        Send a JPEG, PNG, WebP, or PDF. A photo is made smaller on this phone when the writing can stay readable. The
        limit is 1 MB. The file stays here until the server confirms it.
      </p>
      {assignments.length === 0 ? <p className="text-lg">No file homework yet.</p> : null}
      <ul className="flex flex-col gap-6">
        {assignments.map((assignment) => {
          const { pending, submitted } = assignmentFiles(files, assignment.id);
          const hasPrevious = Boolean(submitted) || assignment.serverStatus === "submitted";
          const result = taskNotice[assignment.id];
          const activeUpload = activeUploadAssignment(files);
          const sendingThis = Boolean(progress && progress.total > 0 && activeUpload === assignment.id);
          const notice = result ? (
            <p role={result.tone === "error" ? "alert" : "status"} className="text-lg font-medium">
              {result.text}
            </p>
          ) : pending?.lastError ? (
            <p className="text-lg font-medium">{pending.lastError}</p>
          ) : null;
          return (
            <li key={assignment.id} className="flex flex-col gap-4 border-t-2 border-zinc-950 pt-4">
              <h2 className="text-xl font-semibold">{assignment.title}</h2>
              <p className="text-lg">
                {assignment.sectionName} · {assignment.courseTitle}
              </p>
              <p className="text-lg">{assignment.kind === "BOTH" ? "Both" : "Digital"} · Maximum {assignment.maxPoints}</p>
              {assignment.dueAt ? <p className="text-lg">Due {assignment.dueAt.slice(0, 10)}</p> : null}
              {hasPrevious ? (
                <section aria-label="Previously submitted" className="flex flex-col gap-1 rounded-lg border-2 border-zinc-300 bg-zinc-50 p-3">
                  <h3 className="text-base font-semibold">Previously submitted</h3>
                  <p className="text-lg">Submitted</p>
                  {submitted ? <p className="break-words text-base text-zinc-700">{fileSummary(submitted)}</p> : null}
                </section>
              ) : (
                <p className="text-lg">{localStatus(pending, assignment.serverStatus)}</p>
              )}
              <section aria-label={hasPrevious ? "Submit another file" : undefined} className="flex flex-col gap-2">
                {hasPrevious ? <h3 className="text-base font-semibold">Submit another file</h3> : null}
                {hasPrevious && pending ? <p className="text-lg">{localStatus(pending, assignment.serverStatus)}</p> : null}
                {pending ? <PendingFileRow file={pending} busy={busy} onRemove={(file) => void removeFile(file)} /> : null}
                <label className="flex min-h-12 w-full flex-col justify-center gap-2 rounded-lg border-2 border-zinc-950 px-3 py-2 text-lg font-medium focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-[3px] focus-within:outline-zinc-950">
                  Choose a photo or file
                  <input
                    className="block min-h-12 w-full cursor-pointer text-lg file:mr-3 file:min-h-12 file:rounded-lg file:border-0 file:bg-zinc-950 file:px-4 file:text-lg file:font-medium file:text-white focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-zinc-950"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    disabled={busy}
                    onChange={(event) => {
                      void choose(assignment, event.currentTarget.files);
                      event.currentTarget.value = "";
                    }}
                  />
                </label>
                {sendingThis && progress ? (
                  <p className="text-lg">
                    <progress value={progress.loaded} max={progress.total} /> {Math.round((progress.loaded / progress.total) * 100)}%
                  </p>
                ) : null}
                {notice}
              </section>
            </li>
          );
        })}
      </ul>
      {progress && progress.total > 0 && activeUploadAssignment(files) === null ? (
        <p className="text-lg">
          <progress value={progress.loaded} max={progress.total} /> {Math.round((progress.loaded / progress.total) * 100)}%
        </p>
      ) : null}
      {sendNotice ? (
        <p role={sendLive ? (sendNotice.tone === "error" ? "alert" : "status") : undefined} className="text-lg font-medium">
          {sendNotice.text}
        </p>
      ) : null}
      <button className={buttonClass} type="button" disabled={busy} onClick={() => void send()}>
        Send pending submissions
      </button>
    </div>
  );
}
