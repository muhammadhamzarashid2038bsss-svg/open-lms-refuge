import Link from "next/link";
import { getTranslator } from "@/lib/i18n/server";
import { productName } from "@/lib/product";
import { GuestFrame } from "@/src/components/ui/guest-frame";

export default async function HomePage() {
  const { t } = await getTranslator();
  return (
    <GuestFrame title={productName} lede={t("home.gateLede")}>
      <div className="flex flex-col gap-4">
        <Link
          className="inline-flex min-h-12 items-center justify-center rounded-lg border-2 border-ink bg-ink px-4 text-center text-lg font-medium text-balance text-page"
          href="/sign-in/staff"
        >
          {t("home.staffDoor")}
        </Link>
        <Link
          className="inline-flex min-h-12 items-center justify-center rounded-lg border-2 border-ink bg-page px-4 text-center text-lg font-medium text-balance text-ink"
          href="/sign-in/learner"
        >
          {t("home.learnerDoor")}
        </Link>
      </div>
    </GuestFrame>
  );
}
