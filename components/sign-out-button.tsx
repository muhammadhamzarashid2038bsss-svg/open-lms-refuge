"use client";

import { readDeviceBackup } from "@/lib/device/browser";
import { decideSignOut } from "@/lib/device/offline-decisions";
import { performPhoneSignOut, PHONE_PRIVACY_EVENT } from "@/lib/device/phone-access";
import { revokeServerSession } from "@/lib/device/revoke-session";
import { useT } from "@/components/i18n/locale-provider";
import { LogOut } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { usePhoneSession } from "./phone-session";

// Same lock-then-revoke path as the old home-page button. The header only
// moves where the control sits. It does not start a second sign-out.
export function SignOutButton() {
  const session = usePhoneSession();
  const t = useT();
  return (
    <Button
      variant="ghost"
      className="shrink-0 whitespace-nowrap px-3"
      type="button"
      onClick={() => {
        void (async () => {
          if (!session) {
            window.dispatchEvent(
              new CustomEvent(PHONE_PRIVACY_EVENT, {
                detail: { message: decideSignOut(false).message, claimLocked: false },
              }),
            );
            return;
          }
          await performPhoneSignOut({
            factory: indexedDB,
            readRaw: readDeviceBackup,
            account: { userId: session.userId, centerId: session.centerId },
            authSessionId: session.authSessionId,
            revoke: revokeServerSession,
            onPrivacy: (message, claimLocked) => {
              window.dispatchEvent(new CustomEvent(PHONE_PRIVACY_EVENT, { detail: { message, claimLocked } }));
            },
          });
        })();
      }}
    >
      <LogOut aria-hidden="true" className="size-4" />
      {t("common.signOut")}
    </Button>
  );
}
