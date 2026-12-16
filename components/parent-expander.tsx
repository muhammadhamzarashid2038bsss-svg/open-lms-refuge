"use client";

import { useState, type ReactNode } from "react";

export function FamilyExpander({
  label,
  name,
  children,
}: {
  label: string;
  /// Spoken name when it should be longer than the visible label.
  name?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="family-expander-wrap">
      <button
        type="button"
        className="family-expander"
        aria-expanded={open}
        aria-label={name ?? label}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="family-arrow" data-open={open ? "true" : "false"} aria-hidden="true" />
        {label}
      </button>
      {open ? children : null}
    </div>
  );
}
