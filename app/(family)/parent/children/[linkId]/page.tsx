import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ParentChildView } from "@/components/parent-views";
import { FamilyLoading } from "@/components/parent-loading";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { readParentChild } from "@/lib/data/parent-portal";
import { getTranslator } from "@/lib/i18n/server";

export const instant = false;

export default function ParentChildRoute({ params }: { params: Promise<{ linkId: string }> }) {
  return (
    <Suspense fallback={<FamilyLoading titleKey="parent.loading" />}>
      <ParentChild params={params} />
    </Suspense>
  );
}

async function ParentChild({ params }: { params: Promise<{ linkId: string }> }) {
  const { linkId } = await params;
  await connection();
  const actor = await getActor();
  const guard = pageGuard(actor, "PARENT");
  if (!guard.ok || !actor) redirect(guard.ok ? "/" : guard.redirectTo);
  const { t, locale } = await getTranslator();
  const page = await readParentChild(actor, linkId, locale);
  if (page.kind !== "ok") {
    return <p className="max-w-prose text-lg leading-7">{t("parent.notFound")}</p>;
  }
  return <ParentChildView page={page} t={t} />;
}
