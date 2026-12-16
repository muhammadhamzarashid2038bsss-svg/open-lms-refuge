"use client";

import { useT } from "@/components/i18n/locale-provider";

export function FamilyLoading({ titleKey }: { titleKey: "parent.homeTitle" | "parent.loading" }) {
  const t = useT();
  return (
    <div className="family-stack">
      <h1 className="family-title">{t(titleKey)}</h1>
      <article className="family-card">
        <h2>{t("parent.loading")}</h2>
        <span className="family-placeholder" />
        <span className="family-placeholder" />
      </article>
    </div>
  );
}
