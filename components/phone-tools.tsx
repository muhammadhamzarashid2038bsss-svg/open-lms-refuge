"use client";

import { useEffect, useState } from "react";
import { readDeviceBackup } from "@/lib/device/browser";
import { addVerifiedPractice, waitingForAccount } from "@/lib/device/phone-access";
import { decideSignOut } from "@/lib/device/offline-decisions";
import { Alert } from "@/src/components/ui/alert";
import { useT } from "@/components/i18n/locale-provider";
import { Card } from "@/src/components/ui/card";
import { usePhoneSession } from "./phone-session";
import { ATTENDANCE_SYNC_EVENT } from "@/lib/sync/trigger";
import { secondaryButtonClass } from "./ui";

export function PhoneTools({ userId, centerId }: { userId: string; centerId: string }) {
  const session = usePhoneSession();
  const t = useT();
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
    <Card id="this-phone" data-nav-target="">
      <h2 className="text-xl font-semibold">{t("phone.heading")}</h2>
      <p className="text-lg leading-7">{t("phone.signInEnds")}</p>
      <p className="text-lg leading-7">
        {waiting === null ? t("phone.checkBelow") : t("phone.counted", { count: waiting })}
      </p>
      <p className="text-lg leading-7">{t("phone.countExplain")}</p>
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
        {t("phone.practice")}
      </button>
      {problem ? <Alert variant="error" title={t("common.thisPhone")}>{problem}</Alert> : null}
    </Card>
  );
}
