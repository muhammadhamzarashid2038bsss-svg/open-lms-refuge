import type { ReactNode } from "react";
import { LanguageSelector } from "@/components/i18n/language-selector";

/// Public pages stay out of the signed-in menu. A short card on the soft
/// off-white page is easier to read in bright light than a full-width form.
export function GuestFrame({
  title,
  lede,
  children,
}: {
  title: string;
  lede?: string;
  children: ReactNode;
}) {
  return (
    <div className="app-foundation flex min-h-dvh items-center justify-center px-4 py-8">
      <main id="main-content" className="flex w-full min-w-0 max-w-lg flex-col gap-6 rounded-2xl border border-line bg-card p-6">
        <div className="flex justify-end">
          <LanguageSelector />
        </div>
        <h1 className="break-words text-3xl font-semibold leading-tight text-ink">{title}</h1>
        {lede ? <p className="break-words text-lg leading-7 text-muted">{lede}</p> : null}
        {children}
      </main>
    </div>
  );
}
