import { type ReactNode } from "react";
import { redirect } from "next/navigation";
import { DeviceGate } from "@/components/device-gate";
import { SignedFrame } from "@/components/signed-frame";
import { getActor } from "@/lib/auth/actor";
import { prisma } from "@/lib/db";
import { homeForRole } from "@/lib/auth/permissions";
import { readSessionClock } from "@/lib/auth/session";

// A signed-in page has to wait for the session before any shell is sent.
// Putting that redirect inside <Suspense> makes Next retry the page, which
// traps a shared phone on "Checking this phone…".
export const instant = false;

export default async function SignedInLayout({ children }: { children: ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect("/session/clear");
  // Parent pages use the family layout. This shell is the staff phone.
  if (actor.role === "PARENT") redirect("/parent");
  // The session id is printed into the page by the server. The cookie itself
  // stays httpOnly, and the service worker is not given this value.
  const clock = await readSessionClock();
  if (!clock) redirect("/session/clear");
  const center = await prisma.center.findUnique({
    where: { id: actor.centerId },
    select: { timezone: true },
  });
  return (
    <DeviceGate
      userId={actor.id}
      centerId={actor.centerId}
      home={homeForRole(actor.role)}
      mode="guard"
      authSessionId={clock.authSessionId}
      role={actor.role}
      learnerId={actor.learnerId}
    >
      <SignedFrame
        role={actor.role}
        userName={actor.displayName}
        userId={actor.id}
        centerId={actor.centerId}
        learnerId={actor.learnerId}
        timeZone={center?.timezone ?? null}
      >
        {children}
      </SignedFrame>
    </DeviceGate>
  );
}
