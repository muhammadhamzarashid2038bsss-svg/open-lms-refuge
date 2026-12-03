"use client";

import { useActionState } from "react";
import { signInLearner, type SignInState } from "@/app/actions/auth";
import { Alert } from "@/src/components/ui/alert";
import { PasswordInput } from "./password-input";
import { buttonClass, inputClass, labelClass } from "./ui";

const initial: SignInState = {};

export function LearnerSignInForm() {
  const [state, action, pending] = useActionState(signInLearner, initial);
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className={labelClass}>
        Center code
        <input className={inputClass} name="centerCode" defaultValue="DEMO" autoComplete="off" required />
      </label>
      <label className={labelClass}>
        Learner code
        <input className={inputClass} name="learnerCode" autoComplete="username" placeholder="LNR-0001" required />
      </label>
      <label className={labelClass} htmlFor="learner-pin">
        PIN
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
      {state.error ? <Alert result variant="error" title="Not signed in">{state.error}</Alert> : null}
      <button className={buttonClass} type="submit" disabled={pending}>
        {pending ? "Checking…" : "Sign in"}
      </button>
    </form>
  );
}
