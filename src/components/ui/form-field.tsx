import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";

// Shared field look for the kit and later forms. Full width, and the border
// is included in that width, so a long value cannot push the page sideways.
export const fieldClass =
  "min-h-12 w-full max-w-full rounded-lg border-2 border-ink bg-page px-3 text-lg text-ink";

export function FormField({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  const errorId = `${id}-error`;
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<{ id?: string; "aria-invalid"?: boolean; "aria-describedby"?: string }>, {
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error ? errorId : undefined,
      })
    : children;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label className="text-base font-medium text-ink" htmlFor={id}>
        {label}
      </label>
      {control}
      {error ? (
        <p id={errorId} role="alert" className="break-words text-base font-medium leading-6 text-rose-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}
