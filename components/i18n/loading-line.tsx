"use client";

import { useT } from "@/components/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/messages-en";

export function LoadingLine({ label }: { label: MessageKey }) {
  const t = useT();
  return <p className="p-4 text-lg">{t(label)}</p>;
}
