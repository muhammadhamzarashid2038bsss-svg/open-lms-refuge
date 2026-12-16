import type { ReactNode } from "react";
import type { RoleName } from "@/lib/auth/permissions";

// Drawn in the page, not downloaded. A shared cheap phone should not fetch
// a picture for a greeting, and nothing here moves.
type Paint = { fill: string; accent: string; ink: string };

const PAINT: Record<RoleName, Paint> = {
  STUDENT: { fill: "var(--sky-fill)", accent: "var(--sky-accent)", ink: "var(--sky-ink)" },
  TEACHER: { fill: "var(--lavender-fill)", accent: "var(--lavender-accent)", ink: "var(--lavender-ink)" },
  CENTER_DIRECTOR: { fill: "var(--peach-fill)", accent: "var(--peach-accent)", ink: "var(--peach-ink)" },
  ADMIN: { fill: "var(--pink-fill)", accent: "var(--pink-accent)", ink: "var(--pink-ink)" },
  PARENT: { fill: "var(--stone-fill)", accent: "var(--stone-accent)", ink: "var(--stone-ink)" },
};

function Frame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 160 112" aria-hidden="true" className={className ?? "h-20 w-28 shrink-0"}>
      {children}
    </svg>
  );
}

function Learner({ paint, className }: { paint: Paint; className?: string }) {
  return (
    <Frame className={className}>
      <rect x="14" y="28" width="60" height="64" rx="6" fill="var(--page)" stroke={paint.ink} strokeWidth="3" />
      <rect x="86" y="28" width="60" height="64" rx="6" fill="var(--page)" stroke={paint.ink} strokeWidth="3" />
      <path d="M74 28v64" stroke={paint.accent} strokeWidth="6" strokeLinecap="round" />
      <path d="M26 46h36M26 58h28M98 46h36M98 58h24" stroke={paint.accent} strokeWidth="3" strokeLinecap="round" />
      <g transform="rotate(-38 124 36)">
        <rect x="108" y="18" width="12" height="40" rx="2" fill={paint.accent} />
        <path d="M108 58h12l-6 10z" fill={paint.ink} />
      </g>
    </Frame>
  );
}

function Teacher({ paint, className }: { paint: Paint; className?: string }) {
  return (
    <Frame className={className}>
      <rect x="18" y="10" width="124" height="72" rx="6" fill={paint.ink} />
      <rect x="28" y="20" width="104" height="50" rx="3" fill={paint.fill} />
      <path d="M40 34h70M40 46h52M40 58h36" stroke={paint.ink} strokeWidth="3" strokeLinecap="round" />
      <rect x="22" y="82" width="116" height="10" rx="3" fill={paint.accent} />
      <rect x="48" y="92" width="8" height="12" rx="2" fill={paint.ink} />
      <rect x="104" y="92" width="8" height="12" rx="2" fill={paint.ink} />
    </Frame>
  );
}

function Director({ paint, className }: { paint: Paint; className?: string }) {
  return (
    <Frame className={className}>
      <path d="M12 48 L40 22 L68 48" fill={paint.accent} />
      <rect x="16" y="46" width="48" height="48" rx="4" fill="var(--page)" stroke={paint.ink} strokeWidth="3" />
      <rect x="26" y="56" width="10" height="10" rx="2" fill={paint.accent} />
      <rect x="44" y="56" width="10" height="10" rx="2" fill={paint.accent} />
      <rect x="32" y="74" width="16" height="20" fill={paint.ink} />
      <rect x="84" y="18" width="58" height="76" rx="6" fill="var(--page)" stroke={paint.ink} strokeWidth="3" />
      <rect x="100" y="14" width="26" height="10" rx="3" fill={paint.accent} />
      <path d="M96 44h34M96 58h26M96 72h30" stroke={paint.accent} strokeWidth="3" strokeLinecap="round" />
    </Frame>
  );
}

function Admin({ paint, className }: { paint: Paint; className?: string }) {
  return (
    <Frame className={className}>
      <path
        d="M80 10l42 16v28c0 22-18 36-42 46-24-10-42-24-42-46V26z"
        fill={paint.fill}
        stroke={paint.ink}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="80" cy="54" r="16" fill={paint.accent} />
      <circle cx="80" cy="54" r="6" fill="var(--page)" />
      <path
        d="M80 30v8M80 70v8M56 54h8M96 54h8M63 37l6 6M91 65l6 6M63 71l6-6M91 43l6-6"
        stroke={paint.ink}
        strokeWidth="4"
        strokeLinecap="round"
      />
    </Frame>
  );
}

export function RoleIllustration({ role, className }: { role: RoleName; className?: string }) {
  const paint = PAINT[role];
  if (role === "STUDENT") return <Learner className={className} paint={paint} />;
  if (role === "TEACHER") return <Teacher className={className} paint={paint} />;
  if (role === "CENTER_DIRECTOR") return <Director className={className} paint={paint} />;
  if (role === "PARENT") return <Learner className={className} paint={paint} />;
  return <Admin className={className} paint={paint} />;
}
