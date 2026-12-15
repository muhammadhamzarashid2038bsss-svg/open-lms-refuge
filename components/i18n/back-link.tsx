"use client";

import Link from "next/link";
import { useT } from "@/components/i18n/locale-provider";

/// The visible word stays short. The full phrase is the accessible name.
export function BackLink({ href, label }: { href: string; label: string }) {
  const t = useT();
  return (
    <Link
      href={href}
      aria-label={label}
      className="inline-flex items-center gap-1 font-medium text-ink underline-offset-2 hover:underline"
    >
      <span aria-hidden="true">←</span>
      {t("common.back")}
    </Link>
  );
}
