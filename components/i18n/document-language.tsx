import { Suspense, type ReactNode } from "react";
import { LocaleProvider } from "@/components/i18n/locale-provider";
import { en } from "@/lib/i18n/messages-en";
import { getTranslator } from "@/lib/i18n/server";

/// The language cookie is known only when a request arrives. The static shell
/// keeps the English skip link. The translated page streams in the same request.
export function DocumentLanguage({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <a className="skip-link" href="#main-content">
          {en["common.skipToContent"]}
        </a>
      }
    >
      <LocalizedDocument>{children}</LocalizedDocument>
    </Suspense>
  );
}

async function LocalizedDocument({ children }: { children: ReactNode }) {
  const { locale, t } = await getTranslator();
  return (
    <LocaleProvider locale={locale}>
      <a className="skip-link" href="#main-content">
        {t("common.skipToContent")}
      </a>
      {children}
    </LocaleProvider>
  );
}
