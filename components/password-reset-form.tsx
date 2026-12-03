"use client";

import { useActionState } from "react";
import { resetPasswordAction, type FormState } from "@/app/actions/accounts";
import { Alert } from "@/src/components/ui/alert";
import { FormActions, FormCard, FormFields } from "@/src/components/ui/card";
import { PasswordInput } from "./password-input";
import { buttonClass, inputClass, labelClass } from "./ui";

const initial: FormState = {};

export function PasswordResetForm() {
  const [state, action, pending] = useActionState(resetPasswordAction, initial);
  return (
    <FormCard action={action}>
      <h2 className="text-xl font-semibold">Set a new staff password</h2>
      <p className="text-lg leading-7">
        Directors can set a password for staff at their center. Admins can set one for any staff account. The person is
        signed out everywhere. Tell them the new password in person.
      </p>
      <FormFields>
        <label className={labelClass}>
          Email
          <input className={inputClass} name="email" type="email" required />
        </label>
        <label className={labelClass} htmlFor="new-password">
          New password
          <PasswordInput id="new-password" name="password" minLength={8} required />
        </label>
        <label className={labelClass} htmlFor="confirm-password">
          New password again
          <PasswordInput id="confirm-password" name="confirm" minLength={8} required />
        </label>
      </FormFields>
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      {state.message ? <Alert result variant="success" title="Saved">{state.message}</Alert> : null}
      <FormActions>
        <button className={buttonClass} type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save the new password"}
        </button>
      </FormActions>
    </FormCard>
  );
}
