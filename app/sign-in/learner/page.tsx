import Link from "next/link";
import { LearnerSignInForm } from "@/components/learner-sign-in";
import { getTranslator } from "@/lib/i18n/server";
import { GuestFrame } from "@/src/components/ui/guest-frame";

export default async function LearnerSignInPage() {
  const { t } = await getTranslator();
  return (
    <GuestFrame title={t("auth.learnerTitle")} lede={t("auth.learnerLede")}>
      <p className="text-lg leading-7">{t("auth.learnerPrivacy")}</p>
      <LearnerSignInForm />
      <p className="text-lg">{t("auth.learnerDemo")}</p>
      <Link className="text-lg underline" href="/sign-in/staff">
        {t("home.staffDoor")}
      </Link>
    </GuestFrame>
  );
}
