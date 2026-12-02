import type { RoleName } from "@/lib/auth/permissions";

// Pastel tones from the design foundation. The class strings are written out
// in full so Tailwind can see them. A joined string would be dropped.

export type Tone = "lavender" | "sky" | "mint" | "peach" | "butter" | "rose" | "teal";

export type StatusVariant = "error" | "warning" | "success" | "info";

export const STATUS_TONE: Record<StatusVariant, Tone> = {
  error: "rose",
  warning: "butter",
  success: "mint",
  info: "sky",
};

// Learner sky, teacher lavender, director peach, admin teal.
export const ROLE_TONE: Record<RoleName, Tone> = {
  STUDENT: "sky",
  TEACHER: "lavender",
  CENTER_DIRECTOR: "peach",
  ADMIN: "teal",
};

// Rose is for errors only. A dashboard card uses one of these pastels, and
// the dark ink paired with that fill stays readable in bright light.
export const DASHBOARD_TONES = ["sky", "mint", "butter", "lavender", "peach", "teal"] as const satisfies readonly Tone[];

// A card in the banner's colour looks like part of the banner. Keep every
// other card as asked, and give a matching card the next pastel in
// DASHBOARD_TONES that the banner and the cards beside it are not using.
export function dashboardCardTones(banner: Tone, requested: readonly Tone[]): Tone[] {
  const kept = requested.map((tone) => (tone !== banner && tone !== "rose" ? tone : null));
  const used = new Set<Tone>();
  for (const tone of kept) {
    if (tone) used.add(tone);
  }
  return kept.map((tone) => {
    if (tone) return tone;
    const next = DASHBOARD_TONES.find((candidate) => candidate !== banner && !used.has(candidate));
    const chosen = next ?? DASHBOARD_TONES.find((candidate) => candidate !== banner) ?? "mint";
    used.add(chosen);
    return chosen;
  });
}

type ToneClasses = {
  fill: string;
  accentBg: string;
  accentText: string;
  ink: string;
  border: string;
  // Dark enough for white text in both themes.
  solid: string;
};

export const toneClasses: Record<Tone, ToneClasses> = {
  lavender: {
    fill: "bg-lavender-fill",
    accentBg: "bg-lavender-accent",
    accentText: "text-lavender-accent",
    ink: "text-lavender-ink",
    border: "border-lavender-accent",
    solid: "bg-lavender-solid",
  },
  sky: {
    fill: "bg-sky-fill",
    accentBg: "bg-sky-accent",
    accentText: "text-sky-accent",
    ink: "text-sky-ink",
    border: "border-sky-accent",
    solid: "bg-sky-solid",
  },
  mint: {
    fill: "bg-mint-fill",
    accentBg: "bg-mint-accent",
    accentText: "text-mint-accent",
    ink: "text-mint-ink",
    border: "border-mint-accent",
    solid: "bg-mint-solid",
  },
  peach: {
    fill: "bg-peach-fill",
    accentBg: "bg-peach-accent",
    accentText: "text-peach-accent",
    ink: "text-peach-ink",
    border: "border-peach-accent",
    solid: "bg-peach-solid",
  },
  butter: {
    fill: "bg-butter-fill",
    accentBg: "bg-butter-accent",
    accentText: "text-butter-accent",
    ink: "text-butter-ink",
    border: "border-butter-accent",
    solid: "bg-butter-solid",
  },
  rose: {
    fill: "bg-rose-fill",
    accentBg: "bg-rose-accent",
    accentText: "text-rose-accent",
    ink: "text-rose-ink",
    border: "border-rose-accent",
    solid: "bg-rose-solid",
  },
  teal: {
    fill: "bg-teal-fill",
    accentBg: "bg-teal-accent",
    accentText: "text-teal-accent",
    ink: "text-teal-ink",
    border: "border-teal-accent",
    solid: "bg-teal-solid",
  },
};

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
