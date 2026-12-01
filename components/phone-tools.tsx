"use client";

import { useEffect, useState } from "react";
import { readDeviceBackup } from "@/lib/device/browser";
import { addVerifiedPractice, waitingForAccount } from "@/lib/device/phone-access";
import { decideSignOut } from "@/lib/device/offline-decisions";
import { Alert } from "@/src/components/ui/alert";
import { usePhoneSession } from "./phone-session";
import { ATTENDANCE_SYNC_EVENT } from "@/lib/sync/trigger";
import { secondaryButtonClass } from "./ui";

export function PhoneTools({ userId, centerId }: { userId: string; centerId: string }) {
  const session = usePhoneSession();
  const [waiting, setWaiting] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const aligned = session !== null && session.userId === userId && session.centerId === centerId;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!aligned || !session) return;
      const result = await waitingForAccount({
        factory: indexedDB,
        readRaw: readDeviceBackup,
        account: { userId, centerId },
      });
      if (cancelled) return;
      if (!result.ok) {
        setWaiting(null);
        setProblem(result.message);
        return;
      }
      setWaiting(result.count);
      setProblem(null);
    })();
    const refresh = () => {
      void (async () => {
        if (!aligned || !session) return;
        const result = await waitingForAccount({
          factory: indexedDB,
          readRaw: readDeviceBackup,
          account: { userId, centerId },
        });
        if (cancelled) return;
        if (!result.ok) {
          setWaiting(null);
          setProblem(result.message);
          return;
        }
        setWaiting(result.count);
      })();
    };
    window.addEventListener(ATTENDANCE_SYNC_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(ATTENDANCE_SYNC_EVENT, refresh);
    };
  }, [aligned, centerId, session, userId]);

  return (
    <section id="this-phone" data-nav-target="" className="flex flex-col gap-3 rounded-lg border-2 border-zinc-950 p-4">
      <h2 className="text-xl font-semibold">This phone</h2>
      <p className="text-lg leading-7">
        Sign-in ends after 30 minutes with no use, or after 8 hours. Use Sign out at the top of the page before you hand
        the phone to someone else.
      </p>
      {/* The number is practice rows plus pending attendance only. Practice
          rows never upload. The second sentence says that, so the count is
          not read as every grade, note, or homework file on the phone. */}
      <p className="text-lg leading-7">
        {waiting === null ? "On this phone: check below." : `On this phone: ${waiting} items counted here.`}
      </p>
      <p className="text-lg leading-7">
        This count includes practice records saved only on this phone and attendance marks waiting to send. Practice
        records are not sent. Grades, notes, and homework are not included.
      </p>
      <button
        className={secondaryButtonClass}
        type="button"
        onClick={() => {
          void (async () => {
            if (!aligned) {
              setProblem(decideSignOut(false).message);
              return;
            }
            const saved = await addVerifiedPractice({
              factory: indexedDB,
              readRaw: readDeviceBackup,
              account: { userId, centerId },
            });
            if (!saved.ok) {
              setProblem(saved.message);
              return;
            }
            const result = await waitingForAccount({
              factory: indexedDB,
              readRaw: readDeviceBackup,
              account: { userId, centerId },
            });
            if (!result.ok) {
              setProblem(result.message);
              return;
            }
            setWaiting(result.count);
            setProblem(null);
          })();
        }}
      >
        Save a practice record on this phone
      </button>
      {problem ? <Alert variant="error" title="This phone">{problem}</Alert> : null}
    </section>
  );
}
