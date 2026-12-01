// Shown only when this centre already has an active funder requirement.
// The checkbox is the confirmation step. The download route still refuses a
// learner-level file if that confirmation is missing.

import { Alert } from "@/src/components/ui/alert";
import { FormField } from "@/src/components/ui/form-field";

export function LearnerLevelNotice({
  warning,
  confirmationLabel,
  error,
}: {
  warning: string;
  confirmationLabel: string;
  error?: string | null;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border-4 border-zinc-950 p-3">
      <Alert variant="warning" title="Check this">{warning}</Alert>
      <FormField id="learner-level" label={confirmationLabel} error={error || undefined}>
        <input className="mt-1 size-6 shrink-0" type="checkbox" name="learnerLevelConfirmed" value="yes" />
      </FormField>
    </div>
  );
}
