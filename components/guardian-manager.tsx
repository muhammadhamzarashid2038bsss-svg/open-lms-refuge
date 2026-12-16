"use client";

import { useActionState } from "react";
import { createParentAction, linkGuardianAction, revokeGuardianAction, type GuardianFormState } from "@/app/actions/guardians";
import type { GuardianDesk } from "@/lib/data/guardians";
import { useT } from "@/components/i18n/locale-provider";
import { Alert } from "@/src/components/ui/alert";
import { FormActions, FormCard, FormFields } from "@/src/components/ui/card";
import { PasswordInput } from "./password-input";
import { buttonClass, inputClass, labelClass, secondaryButtonClass } from "./ui";

const initial: GuardianFormState = {};

export function GuardianManager({ desk }: { desk: GuardianDesk }) {
  const t = useT();
  const [created, create, creating] = useActionState(createParentAction, initial);
  const [linked, link, linking] = useActionState(linkGuardianAction, initial);
  const firstParent = desk.parents[0]?.id ?? "";
  const firstLearner = desk.learners[0]?.id ?? "";
  return (
    <section className="flex flex-col gap-4" aria-labelledby="guardians-heading">
      <h2 id="guardians-heading" className="text-xl font-semibold">
        {t("guardian.heading")}
      </h2>
      <p className="max-w-prose text-lg leading-7">{t("guardian.lede")}</p>
      <FormCard action={create}>
        <FormFields>
          <label className={labelClass}>
            {t("guardian.name")}
            <input className={inputClass} name="name" type="text" autoComplete="name" maxLength={80} />
            <span className="mt-1 block text-base font-normal">{t("guardian.nameHint")}</span>
          </label>
          <label className={labelClass}>
            {t("guardian.email")}
            <input className={inputClass} name="email" type="email" autoComplete="off" required />
          </label>
          <label className={labelClass} htmlFor="guardian-password">
            {t("guardian.password")}
            <PasswordInput id="guardian-password" name="password" minLength={8} required />
          </label>
          <label className={labelClass} htmlFor="guardian-password-again">
            {t("guardian.passwordAgain")}
            <PasswordInput id="guardian-password-again" name="confirm" minLength={8} required />
          </label>
        </FormFields>
        {created.errorKey ? <Alert result variant="error" title={t("guardian.hidden")}>{t(created.errorKey)}</Alert> : null}
        {created.messageKey ? <Alert result variant="success" title={t("guardian.created")}>{t(created.messageKey)}</Alert> : null}
        <FormActions>
          <button className={buttonClass} type="submit" disabled={creating}>
            {creating ? t("guardian.creating") : t("guardian.create")}
          </button>
        </FormActions>
      </FormCard>
      {desk.parents.length === 0 ? <p className="text-lg leading-7">{t("guardian.none")}</p> : null}
      {desk.parents.length > 0 && desk.learners.length > 0 ? (
        <FormCard action={link}>
          <FormFields>
            <label className={labelClass}>
              {t("guardian.parent")}
              <select className={inputClass} name="parentId" defaultValue={firstParent} required>
                {desk.parents.map((parent) => (
                  <option key={parent.id} value={parent.id}>
                    {parent.email}
                    {parent.active ? "" : " · off"}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              {t("guardian.child")}
              <select className={inputClass} name="learnerId" defaultValue={firstLearner} required>
                {desk.learners.map((learner) => (
                  <option key={learner.id} value={learner.id}>
                    {learner.displayName} · {learner.learnerCode}
                  </option>
                ))}
              </select>
            </label>
          </FormFields>
          {linked.errorKey ? <Alert result variant="error" title={t("guardian.hidden")}>{t(linked.errorKey)}</Alert> : null}
          {linked.messageKey ? <Alert result variant="success" title={t("guardian.linked")}>{t(linked.messageKey)}</Alert> : null}
          <FormActions>
            <button className={buttonClass} type="submit" disabled={linking}>
              {linking ? t("guardian.linking") : t("guardian.link")}
            </button>
          </FormActions>
        </FormCard>
      ) : null}
      <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {desk.parents.map((parent) => (
          <li key={parent.id} className="min-w-0 rounded-xl border border-line bg-card p-3">
            <p className="break-all text-lg font-medium">{parent.email}</p>
            <p className="text-base">{parent.active ? "on" : "off"}</p>
            {parent.children.length === 0 ? <p className="mt-2 text-base">{t("guardian.noChildren")}</p> : null}
            <ul className="mt-2 flex flex-col gap-2">
              {parent.children.map((child) => (
                <li key={child.linkId} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="min-w-0 break-words text-base">
                    {child.displayName} · {child.learnerCode}
                  </p>
                  <RevokeLink linkId={child.linkId} />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RevokeLink({ linkId }: { linkId: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(revokeGuardianAction, initial);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="linkId" value={linkId} />
      {state.errorKey ? <Alert result variant="error" title={t("guardian.hidden")}>{t(state.errorKey)}</Alert> : null}
      {state.messageKey ? <Alert result variant="success" title={t("guardian.revoked")}>{t(state.messageKey)}</Alert> : null}
      <button className={secondaryButtonClass} type="submit" disabled={pending}>
        {t("guardian.revoke")}
      </button>
    </form>
  );
}
