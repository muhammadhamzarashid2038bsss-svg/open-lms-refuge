"use client";

import { useActionState } from "react";
import { signInParent, type SignInState } from "@/app/actions/auth";
import { LOGIN_MESSAGES } from "@/lib/auth/constants";
import { Alert } from "@/src/components/ui/alert";
import { useT } from "@/components/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/messages-en";
import { PasswordInput } from "./password-input";
import { buttonClass, inputClass, labelClass } from "./ui";

const initial: SignInState = {};

export function ParentSignInForm() {
  const [state, action, pending] = useActionState(signInParent, initial);
  const t = useT();
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className={labelClass}>
        {t("common.email")}
        <input className={inputClass} name="email" type="email" autoComplete="username" required />
      </label>
      <label className={labelClass} htmlFor="parent-password">
        {t("common.password")}
        <PasswordInput id="parent-password" name="password" autoComplete="current-password" required />
      </label>
      {state.error ? (
        <Alert result variant="error" title={t("common.notSignedIn")}>
          {parentSignInError(state.error, t)}
        </Alert>
      ) : null}
      <button className={buttonClass} type="submit" disabled={pending}>
        {pending ? t("common.checking") : t("common.signIn")}
      </button>
    </form>
  );
}

const PARENT_ERRORS: Record<string, MessageKey> = {
  [LOGIN_MESSAGES.mismatch]: "auth.loginMismatch",
  [LOGIN_MESSAGES.locked]: "auth.loginLocked",
  [LOGIN_MESSAGES.deactivated]: "auth.loginDeactivated",
};

function parentSignInError(message: string, t: ReturnType<typeof useT>): string {
  const key = PARENT_ERRORS[message];
  return key ? t(key) : message;
}
