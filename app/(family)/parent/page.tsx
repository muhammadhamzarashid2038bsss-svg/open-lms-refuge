import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ParentHomeView } from "@/components/parent-views";
import { FamilyLoading } from "@/components/parent-loading";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listParentChildren } from "@/lib/data/parent-portal";
import { getTranslator } from "@/lib/i18n/server";

export const instant = false;

export default function ParentHomeRoute() {
  return (
    <Suspense fallback={<FamilyLoading titleKey="parent.homeTitle" />}>
      <ParentHome />
    </Suspense>
  );
}

async function ParentHome() {
  // connection() keeps this page off the prerender and the prefetch cache.
  // "Now" is read on the request, in the centre time zone, not at build time.
  await connection();
  const actor = await getActor();
  const guard = pageGuard(actor, "PARENT");
  if (!guard.ok || !actor) redirect(guard.ok ? "/" : guard.redirectTo);
  const { t, locale } = await getTranslator();
  const children = await listParentChildren(actor, locale);
  return <ParentHomeView childCards={children ?? []} t={t} />;
}
