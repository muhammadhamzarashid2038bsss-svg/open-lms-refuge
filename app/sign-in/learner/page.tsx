import Link from "next/link";
import { Suspense } from "react";
import { LearnerSignInForm } from "@/components/learner-sign-in";
import { getTranslator } from "@/lib/i18n/server";
import { translatorFor, type Translator } from "@/lib/i18n/translate";
import { GuestFrame } from "@/src/components/ui/guest-frame";

export default function LearnerSignInPage() {
  return (
    <Suspense fallback={<LearnerSignIn t={translatorFor("en")} />}>
      <LearnerSignInFromCookie />
    </Suspense>
  );
}

async function LearnerSignInFromCookie() {
  const { t } = await getTranslator();
  return <LearnerSignIn t={t} />;
}

function LearnerSignIn({ t }: { t: Translator }) {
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
