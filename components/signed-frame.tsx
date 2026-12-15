"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { RoleName } from "@/lib/auth/permissions";
import { isPlainPrintPath } from "@/lib/print-path";
import { AppShell } from "@/src/components/ui/app-shell";
import { RoleStatus } from "./role-status";
import { SignOutButton } from "./sign-out-button";

/// One frame for every signed-in page. The print view stays plain: a sidebar
/// and a colored page would waste ink and hide the report.
export function SignedFrame({
  role,
  userName,
  userId,
  centerId,
  learnerId,
  timeZone,
  children,
}: {
  role: RoleName;
  userName: string;
  userId: string;
  centerId: string;
  learnerId: string | null;
  timeZone?: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "";
  if (isPlainPrintPath(pathname)) return children;
  return (
    <AppShell role={role} userName={userName} signOut={<SignOutButton />} timeZone={timeZone}>
      <div className="mb-3 min-w-0 print:hidden">
        <RoleStatus role={role} userId={userId} centerId={centerId} learnerId={learnerId} />
      </div>
      {children}
    </AppShell>
  );
}
