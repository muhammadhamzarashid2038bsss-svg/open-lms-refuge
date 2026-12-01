// One quiet drawing for an empty list. It is inline so a phone does not
// download a picture, and it does not move.
export function EmptyIllustration() {
  return (
    <svg viewBox="0 0 160 112" aria-hidden="true" className="h-20 w-28 text-muted">
      <rect x="28" y="36" width="104" height="60" rx="8" fill="var(--page)" stroke="currentColor" strokeWidth="3" />
      <path d="M28 52h104" stroke="currentColor" strokeWidth="3" />
      <rect x="46" y="24" width="28" height="16" rx="4" fill="var(--butter-fill)" stroke="currentColor" strokeWidth="3" />
      <circle cx="80" cy="74" r="10" fill="none" stroke="var(--sky-accent)" strokeWidth="3" />
    </svg>
  );
}
