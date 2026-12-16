import Link from "next/link";
import { Suspense } from "react";
import { StaffSignInForm } from "@/components/staff-sign-in";
import { getTranslator } from "@/lib/i18n/server";
import { translatorFor, type Translator } from "@/lib/i18n/translate";
import { GuestFrame } from "@/src/components/ui/guest-frame";

export default function StaffSignInPage() {
  return (
    <Suspense fallback={<StaffSignIn t={translatorFor("en")} />}>
      <StaffSignInFromCookie />
    </Suspense>
  );
}

async function StaffSignInFromCookie() {
  const { t } = await getTranslator();
  return <StaffSignIn t={t} />;
}

function StaffSignIn({ t }: { t: Translator }) {
  return (
    <GuestFrame title={t("auth.staffTitle")} lede={t("auth.staffLede")}>
      <StaffSignInForm />
      <p className="text-lg">{t("auth.staffDemo")}</p>
      <Link className="text-lg underline" href="/sign-in/learner">
        {t("home.learnerDoor")}
      </Link>
    </GuestFrame>
  );
}
