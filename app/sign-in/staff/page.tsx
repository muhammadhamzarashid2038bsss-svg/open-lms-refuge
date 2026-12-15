import Link from "next/link";
import { StaffSignInForm } from "@/components/staff-sign-in";
import { getTranslator } from "@/lib/i18n/server";
import { GuestFrame } from "@/src/components/ui/guest-frame";

export default async function StaffSignInPage() {
  const { t } = await getTranslator();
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
