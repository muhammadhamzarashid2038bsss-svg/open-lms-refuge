"use client";

import { useActionState } from "react";
import { signInStaff, type SignInState } from "@/app/actions/auth";
import { Alert } from "@/src/components/ui/alert";
import { useT } from "@/components/i18n/locale-provider";
import { PasswordInput } from "./password-input";
import { buttonClass, inputClass, labelClass } from "./ui";

const initial: SignInState = {};

export function StaffSignInForm() {
  const [state, action, pending] = useActionState(signInStaff, initial);
  const t = useT();
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className={labelClass}>
        {t("common.email")}
        <input className={inputClass} name="email" type="email" autoComplete="username" required />
      </label>
      <label className={labelClass} htmlFor="staff-password">
        {t("common.password")}
        <PasswordInput id="staff-password" name="password" autoComplete="current-password" required />
      </label>
      {state.error ? <Alert result variant="error" title={t("common.notSignedIn")}>{state.error}</Alert> : null}
      <button className={buttonClass} type="submit" disabled={pending}>
        {pending ? t("common.checking") : t("common.signIn")}
      </button>
    </form>
  );
}
