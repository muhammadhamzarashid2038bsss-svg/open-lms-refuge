"use client";

import { useActionState } from "react";
import { signInLearner, type SignInState } from "@/app/actions/auth";
import { Alert } from "@/src/components/ui/alert";
import { useT } from "@/components/i18n/locale-provider";
import { PasswordInput } from "./password-input";
import { buttonClass, inputClass, labelClass } from "./ui";

const initial: SignInState = {};

export function LearnerSignInForm() {
  const [state, action, pending] = useActionState(signInLearner, initial);
  const t = useT();
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className={labelClass}>
        {t("common.centerCode")}
        <input className={inputClass} name="centerCode" defaultValue="DEMO" autoComplete="off" required />
      </label>
      <label className={labelClass}>
        {t("common.learnerCode")}
        <input className={inputClass} name="learnerCode" autoComplete="username" placeholder="LNR-0001" required />
      </label>
      <label className={labelClass} htmlFor="learner-pin">
        {t("common.pin")}
        <PasswordInput
          id="learner-pin"
          name="pin"
          inputMode="numeric"
          autoComplete="current-password"
          minLength={4}
          maxLength={4}
          pattern="[0-9]{4}"
          required
        />
      </label>
      {state.error ? <Alert result variant="error" title={t("common.notSignedIn")}>{state.error}</Alert> : null}
      <button className={buttonClass} type="submit" disabled={pending}>
        {pending ? t("common.checking") : t("common.signIn")}
      </button>
    </form>
  );
}
