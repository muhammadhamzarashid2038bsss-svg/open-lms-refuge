"use client";

import { useState, type ReactNode } from "react";
import { cx } from "./tones";

export type SectionTab = {
  id: string;
  label: string;
  panel: ReactNode;
};

/// Hides the other blocks instead of unmounting them, so a half-filled form
/// is still there when the person comes back to that tab.
export function SectionTabs({ tabs, label }: { tabs: SectionTab[]; label: string }) {
  const [current, setCurrent] = useState(tabs[0]?.id ?? "");
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div role="tablist" aria-label={label} className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const selected = tab.id === current;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`${tab.id}-tab`}
              aria-selected={selected}
              aria-controls={`${tab.id}-panel`}
              className={cx(
                "inline-flex min-h-12 min-w-0 items-center justify-center rounded-lg border-2 px-4 text-lg font-medium break-words",
                selected ? "border-ink bg-ink text-page" : "border-ink bg-page text-ink",
              )}
              onClick={() => setCurrent(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${tab.id}-panel`}
          aria-labelledby={`${tab.id}-tab`}
          hidden={tab.id !== current}
          className="min-w-0"
        >
          {tab.panel}
        </div>
      ))}
    </div>
  );
}
