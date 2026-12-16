import Link from "next/link";
import { Suspense } from "react";
import { ParentSignInForm } from "@/components/parent-sign-in";
import { getTranslator } from "@/lib/i18n/server";
import { translatorFor, type Translator } from "@/lib/i18n/translate";
import { GuestFrame } from "@/src/components/ui/guest-frame";

export default function ParentSignInPage() {
  return (
    <Suspense fallback={<ParentSignIn t={translatorFor("en")} />}>
      <ParentSignInFromCookie />
    </Suspense>
  );
}

async function ParentSignInFromCookie() {
  const { t } = await getTranslator();
  return <ParentSignIn t={t} />;
}

function ParentSignIn({ t }: { t: Translator }) {
  return (
    <GuestFrame title={t("auth.parentTitle")} lede={t("auth.parentLede")}>
      <ParentSignInForm />
      <Link className="text-lg underline" href="/">
        {t("auth.parentBack")}
      </Link>
    </GuestFrame>
  );
}
