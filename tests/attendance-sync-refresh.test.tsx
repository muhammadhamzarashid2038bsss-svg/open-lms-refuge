// @vitest-environment happy-dom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AttendanceSync } from "@/components/attendance-sync";
import { ATTENDANCE_SAVED_EVENT } from "@/lib/sync/trigger";
import type { SyncReport } from "@/lib/sync/run";

const refresh = vi.fn();
const runAttendanceSync = vi.fn();
const readAttendanceSyncSnapshot = vi.fn();
// Next.js keeps the same router object across ordinary re-renders. A new
// object on every render would restart the listener and send twice.
const router = { refresh };

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

vi.mock("@/lib/sync/run", async () => {
  const actual = await vi.importActual<typeof import("@/lib/sync/run")>("@/lib/sync/run");
  return {
    ...actual,
    runAttendanceSync: (...args: unknown[]) => runAttendanceSync(...args),
    readAttendanceSyncSnapshot: (...args: unknown[]) => readAttendanceSyncSnapshot(...args),
  };
});

const empty: SyncReport = {
  status: "waiting",
  message: "No attendance is waiting to send.",
  waiting: 0,
  rejected: 0,
  retrying: 0,
  lastSuccessAt: null,
  rejections: [],
  nextAttemptAt: null,
};

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  refresh.mockClear();
  runAttendanceSync.mockReset();
  readAttendanceSyncSnapshot.mockReset();
  readAttendanceSyncSnapshot.mockResolvedValue(empty);
  vi.stubGlobal("indexedDB", {});
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("attendance history refresh", () => {
  it("refreshes after a confirmed automatic send and a confirmed Sync now, and not after a save, a retry, or a failure", async () => {
    const sent: SyncReport = {
      ...empty,
      status: "sent",
      message: "Attendance saved on this phone was confirmed by the server.",
    };
    runAttendanceSync.mockResolvedValueOnce(sent);
    await act(async () => {
      root.render(<AttendanceSync userId="user-1" centerId="center-1" />);
    });
    await flush();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(runAttendanceSync).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("Attendance waiting to send: 0");

    await act(async () => {
      root.render(<AttendanceSync userId="user-1" centerId="center-1" />);
    });
    await flush();
    expect(runAttendanceSync).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);

    refresh.mockClear();
    readAttendanceSyncSnapshot.mockResolvedValueOnce({
      ...empty,
      waiting: 1,
      message: "Attendance is saved on this phone and waiting to send.",
    });
    await act(async () => {
      window.dispatchEvent(new Event(ATTENDANCE_SAVED_EVENT));
    });
    await flush();
    expect(container.textContent).toContain("Attendance waiting to send: 1");
    expect(refresh).not.toHaveBeenCalled();
    expect(runAttendanceSync).toHaveBeenCalledTimes(1);

    const retrying: SyncReport = {
      ...empty,
      status: "waiting",
      waiting: 1,
      retrying: 1,
      message: "Attendance is saved on this phone and waiting to send.",
    };
    runAttendanceSync.mockResolvedValueOnce(retrying);
    readAttendanceSyncSnapshot.mockResolvedValueOnce(retrying);
    const button = () => container.querySelector("button");
    await act(async () => {
      button()?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await flush();
    expect(refresh).not.toHaveBeenCalled();
    expect(runAttendanceSync).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("Attendance waiting to try again: 1");

    runAttendanceSync.mockResolvedValueOnce(sent);
    await act(async () => {
      button()?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await flush();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(runAttendanceSync).toHaveBeenCalledTimes(3);

    refresh.mockClear();
    const failed: SyncReport = {
      ...empty,
      status: "unreachable",
      waiting: 1,
      message: "The server cannot be reached. The phone being online is not enough.",
    };
    runAttendanceSync.mockResolvedValueOnce(failed);
    await act(async () => {
      button()?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await flush();
    expect(refresh).not.toHaveBeenCalled();
    expect(runAttendanceSync).toHaveBeenCalledTimes(4);
    expect(container.textContent).toContain("The server cannot be reached.");
  });
});
