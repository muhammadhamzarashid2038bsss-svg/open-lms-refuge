"use client";

import { useActionState } from "react";
import { createAssignmentAction, type FormState } from "@/app/actions/assignments";
import { CREATABLE_ASSIGNMENT_KINDS, assignmentKindLabel, assignmentKindNote } from "@/lib/lms/gradebook";
import { Alert } from "@/src/components/ui/alert";
import { FormActions, FormCard, FormFields } from "@/src/components/ui/card";
import { buttonClass, inputClass, labelClass } from "./ui";

const initial: FormState = {};

export function CreateAssignmentForm({ sectionId, offeringId }: { sectionId: string; offeringId?: string }) {
  const [state, action, pending] = useActionState(createAssignmentAction, initial);
  return (
    <FormCard action={action}>
      <h2 className="text-xl font-semibold">New assignment</h2>
      <input type="hidden" name="sectionId" value={sectionId} />
      {offeringId ? <input type="hidden" name="offeringId" value={offeringId} /> : null}
      <FormFields>
      <label className={labelClass}>
        Name
        <input className={inputClass} name="title" required minLength={2} maxLength={80} />
      </label>
      <label className={labelClass}>
        Kind
        <select className={inputClass} name="kind" defaultValue="PAPER" required>
          {CREATABLE_ASSIGNMENT_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {assignmentKindLabel(kind)}
            </option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        Maximum mark
        <input className={inputClass} name="maxPoints" inputMode="decimal" required placeholder="20" />
      </label>
      </FormFields>
      <ul className="flex flex-col gap-1 text-base leading-6 text-zinc-700">
        {CREATABLE_ASSIGNMENT_KINDS.map((kind) => (
          <li key={kind}>
            <span className="font-medium text-zinc-950">{assignmentKindLabel(kind)}. </span>
            {assignmentKindNote(kind)}
          </li>
        ))}
      </ul>
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      <FormActions>
        <button className={buttonClass} type="submit" disabled={pending}>
          {pending ? "Saving…" : "Add assignment"}
        </button>
      </FormActions>
    </FormCard>
  );
}
