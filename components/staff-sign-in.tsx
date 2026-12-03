"use client";

import { useActionState } from "react";
import { signInStaff, type SignInState } from "@/app/actions/auth";
import { Alert } from "@/src/components/ui/alert";
import { PasswordInput } from "./password-input";
import { buttonClass, inputClass, labelClass } from "./ui";

const initial: SignInState = {};

export function StaffSignInForm() {
  const [state, action, pending] = useActionState(signInStaff, initial);
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className={labelClass}>
        Email
        <input className={inputClass} name="email" type="email" autoComplete="username" required />
      </label>
      <label className={labelClass} htmlFor="staff-password">
        Password
        <PasswordInput id="staff-password" name="password" autoComplete="current-password" required />
      </label>
      {state.error ? <Alert result variant="error" title="Not signed in">{state.error}</Alert> : null}
      <button className={buttonClass} type="submit" disabled={pending}>
        {pending ? "Checking…" : "Sign in"}
      </button>
    </form>
  );
}
