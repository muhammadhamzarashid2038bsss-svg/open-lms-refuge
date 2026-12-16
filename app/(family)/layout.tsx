import { type ReactNode } from "react";
import { redirect } from "next/navigation";
import { logout } from "@/app/actions/auth";
import { ParentLanguageSwitch } from "@/components/parent-language";
import { getActor } from "@/lib/auth/actor";
import { homeForRole } from "@/lib/auth/permissions";
import { readSessionClock } from "@/lib/auth/session";
import { getTranslator } from "@/lib/i18n/server";
import { productName } from "@/lib/product";
import "./family.css";

// Families do not use the staff phone shell. The session cookie, its expiry,
// and sign-out still go through the same server session.
export const instant = false;

export default async function FamilyLayout({ children }: { children: ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect("/session/clear");
  if (actor.role !== "PARENT") redirect(homeForRole(actor.role));
  const clock = await readSessionClock();
  if (!clock) redirect("/session/clear");
  const { t } = await getTranslator();
  return (
    <div className="family-portal">
      <div className="family-frame">
        <header className="family-header">
          <div className="family-brand">
            <p className="family-brand-name">{productName}</p>
            <p className="family-brand-note">{t("parent.forFamilies")}</p>
          </div>
          <div className="family-tools">
            <ParentLanguageSwitch />
            <form className="family-sign-out-form" action={logout}>
              <button className="family-sign-out" type="submit">
                {t("common.signOut")}
              </button>
            </form>
          </div>
        </header>
        <main id="main-content" className="family-main">
          {children}
        </main>
      </div>
    </div>
  );
}
