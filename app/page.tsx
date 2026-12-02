import Link from "next/link";
import { productName, productTagline } from "@/lib/product";
import { GuestFrame } from "@/src/components/ui/guest-frame";

export default function HomePage() {
  return (
    <GuestFrame
      title={productName}
      lede={`${productTagline} Sign in for this learning center. Use the staff door or the learner door. Sign out when you finish, especially on a shared phone.`}
    >
      <div className="flex flex-col gap-4">
        <Link
          className="inline-flex min-h-12 items-center justify-center rounded-lg border-2 border-ink bg-ink px-4 text-lg font-medium text-page"
          href="/sign-in/staff"
        >
          Staff sign-in
        </Link>
        <Link
          className="inline-flex min-h-12 items-center justify-center rounded-lg border-2 border-ink bg-page px-4 text-lg font-medium text-ink"
          href="/sign-in/learner"
        >
          Learner sign-in
        </Link>
      </div>
    </GuestFrame>
  );
}
