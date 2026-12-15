import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoadingLine } from "@/components/i18n/loading-line";
import { LearnerHomework } from "@/components/learner-homework";
import { Shell } from "@/components/ui";
import { getTranslator } from "@/lib/i18n/server";
import { getActor } from "@/lib/auth/actor";
import { pageGuard } from "@/lib/auth/permissions";
import { listLearnerHomework } from "@/lib/data/learner-homework";

export const instant = false;

export default async function StudentHomeworkPage() {
  return (
    <Suspense fallback={<LoadingLine label="page.homework.loading" />}>
      <Homework />
    </Suspense>
  );
}

async function Homework() {
  const actor = await getActor();
  const guard = pageGuard(actor, "STUDENT");
  if (!guard.ok) redirect(guard.redirectTo);
  const assignments = actor ? await listLearnerHomework(actor) : null;
  const { t } = await getTranslator();
  if (!actor?.learnerId || !assignments) redirect("/student");
  return (
    <Shell title={t("page.homework.title")} lede={t("page.homework.lede")}>
      <p className="text-lg">
        <Link className="underline" href="/student">
          {t("page.homework.backHome")}
        </Link>
      </p>
      <LearnerHomework centerId={actor.centerId} userId={actor.id} learnerId={actor.learnerId} assignments={assignments} />
    </Shell>
  );
}
