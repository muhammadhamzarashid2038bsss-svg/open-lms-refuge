import type { RoleName } from "@/lib/auth/permissions";

// Pastel tones from the design foundation. The class strings are written out
// in full so Tailwind can see them. A joined string would be dropped.
//
// Butter is the amber status colour for warnings and a late mark. It is not
// a widget colour. Rose is the error status. A blush widget has no thick
// bar, so an error alert stays visually separate.

export type Tone = "lavender" | "sky" | "mint" | "peach" | "butter" | "rose" | "teal" | "blush" | "pink" | "stone";

export type StatusVariant = "error" | "warning" | "success" | "info";

export const STATUS_TONE: Record<StatusVariant, Tone> = {
  error: "rose",
  warning: "butter",
  success: "mint",
  info: "sky",
};

// Learner sky, teacher lavender, director peach, admin pink.
// Admin used to be teal, which is the same green family as the sync strip.
export const ROLE_TONE: Record<RoleName, Tone> = {
  STUDENT: "sky",
  TEACHER: "lavender",
  CENTER_DIRECTOR: "peach",
  ADMIN: "pink",
  PARENT: "stone",
};

export type ToneFamily = "red" | "orange" | "green" | "blue" | "violet" | "pink" | "stone" | "amber";

// Mint and teal are one green family. Blush is red. Rose stays an error
// status in that same red family, so a home widget does not use it.
export const TONE_FAMILY: Record<Tone, ToneFamily> = {
  blush: "red",
  rose: "red",
  peach: "orange",
  butter: "amber",
  mint: "green",
  teal: "green",
  sky: "blue",
  lavender: "violet",
  pink: "pink",
  stone: "stone",
};

// Families a home widget may use, in an order where blush never sits next
// to peach. Green is absent: the sync strip owns it on every home.
const HOME_TONE_ORDER = ["sky", "lavender", "blush", "stone", "peach", "pink"] as const satisfies readonly Tone[];

const TOO_CLOSE = new Set(["blush|peach", "peach|blush"]);

// The full list for one role, after the banner colour and the green family
// are removed. This does not wrap. If a home needs more widgets than this
// list, the extra ones are simply missing and must be reported.
//
// Counts that fit today:
// Learner: work, homework, record, then the shared "Your sections" colour. Phone is plain.
// Teacher: attendance, gradebook, records, conflicts, handoff. Phone is plain.
// Director: learners, performance, check-ins, notes, handoff.
// Admin: accounts, courses, audit, export.
export function homeWidgetTones(role: RoleName): Tone[] {
  const bannerFamily = TONE_FAMILY[ROLE_TONE[role]];
  const chosen: Tone[] = [];
  for (const tone of HOME_TONE_ORDER) {
    if (TONE_FAMILY[tone] === bannerFamily || TONE_FAMILY[tone] === "green") continue;
    const previous = chosen[chosen.length - 1];
    if (previous && TOO_CLOSE.has(`${previous}|${tone}`)) continue;
    chosen.push(tone);
  }
  return chosen;
}

// One widget, one family. Throws instead of repeating a colour when a home
// asks for more widgets than the free families.
export function homeToneAt(role: RoleName, index: number): Tone {
  const tone = homeWidgetTones(role)[index];
  if (!tone) {
    throw new Error(`Home ${role} has no free colour at position ${index}.`);
  }
  return tone;
}

// Course colour for a class block. Blush and rose stay out: a red block
// reads as an error. Green and butter stay out so a class does not look
// like the sync strip or a warning.
export const DASHBOARD_TONES = ["sky", "lavender", "peach", "pink", "stone", "mint"] as const satisfies readonly Tone[];

// Swatches on the interface kit. Teal is listed with mint because they are
// one green family, not a second colour to assign on a home.
export const PALETTE_SWATCHES = ["blush", "peach", "mint", "teal", "sky", "lavender", "pink", "stone"] as const satisfies readonly Tone[];

// Older call sites asked for a list of tones. The list they asked for is
// ignored: butter and green used to come back from that list. The shared
// order above is what a home actually gets, and it does not repeat a family
// when the list runs out.
export function dashboardCardTones(banner: Tone, requested: readonly Tone[]): Tone[] {
  const role = (Object.keys(ROLE_TONE) as RoleName[]).find((name) => ROLE_TONE[name] === banner);
  const pool = role ? homeWidgetTones(role) : [];
  const out: Tone[] = [];
  for (let index = 0; index < requested.length; index += 1) {
    const tone = pool[index];
    if (!tone) break;
    out.push(tone);
  }
  return out;
}

type ToneClasses = {
  fill: string;
  // Written in full so a file-card test class can sit beside it and still lose.
  fillImportant: string;
  accentBg: string;
  accentText: string;
  ink: string;
  border: string;
  ring: string;
  // Dark enough for white text in both themes.
  solid: string;
};

export const toneClasses: Record<Tone, ToneClasses> = {
  lavender: {
    fill: "bg-lavender-fill",
    fillImportant: "bg-lavender-fill!",
    accentBg: "bg-lavender-accent",
    accentText: "text-lavender-accent",
    ink: "text-lavender-ink",
    border: "border-lavender-accent",
    ring: "ring-lavender-accent",
    solid: "bg-lavender-solid",
  },
  sky: {
    fill: "bg-sky-fill",
    fillImportant: "bg-sky-fill!",
    accentBg: "bg-sky-accent",
    accentText: "text-sky-accent",
    ink: "text-sky-ink",
    border: "border-sky-accent",
    ring: "ring-sky-accent",
    solid: "bg-sky-solid",
  },
  mint: {
    fill: "bg-mint-fill",
    fillImportant: "bg-mint-fill!",
    accentBg: "bg-mint-accent",
    accentText: "text-mint-accent",
    ink: "text-mint-ink",
    border: "border-mint-accent",
    ring: "ring-mint-accent",
    solid: "bg-mint-solid",
  },
  peach: {
    fill: "bg-peach-fill",
    fillImportant: "bg-peach-fill!",
    accentBg: "bg-peach-accent",
    accentText: "text-peach-accent",
    ink: "text-peach-ink",
    border: "border-peach-accent",
    ring: "ring-peach-accent",
    solid: "bg-peach-solid",
  },
  butter: {
    fill: "bg-butter-fill",
    fillImportant: "bg-butter-fill!",
    accentBg: "bg-butter-accent",
    accentText: "text-butter-accent",
    ink: "text-butter-ink",
    border: "border-butter-accent",
    ring: "ring-butter-accent",
    solid: "bg-butter-solid",
  },
  rose: {
    fill: "bg-rose-fill",
    fillImportant: "bg-rose-fill!",
    accentBg: "bg-rose-accent",
    accentText: "text-rose-accent",
    ink: "text-rose-ink",
    border: "border-rose-accent",
    ring: "ring-rose-accent",
    solid: "bg-rose-solid",
  },
  teal: {
    fill: "bg-teal-fill",
    fillImportant: "bg-teal-fill!",
    accentBg: "bg-teal-accent",
    accentText: "text-teal-accent",
    ink: "text-teal-ink",
    border: "border-teal-accent",
    ring: "ring-teal-accent",
    solid: "bg-teal-solid",
  },
  blush: {
    fill: "bg-blush-fill",
    fillImportant: "bg-blush-fill!",
    accentBg: "bg-blush-accent",
    accentText: "text-blush-accent",
    ink: "text-blush-ink",
    border: "border-blush-accent",
    ring: "ring-blush-accent",
    solid: "bg-blush-solid",
  },
  pink: {
    fill: "bg-pink-fill",
    fillImportant: "bg-pink-fill!",
    accentBg: "bg-pink-accent",
    accentText: "text-pink-accent",
    ink: "text-pink-ink",
    border: "border-pink-accent",
    ring: "ring-pink-accent",
    solid: "bg-pink-solid",
  },
  stone: {
    fill: "bg-stone-fill",
    fillImportant: "bg-stone-fill!",
    accentBg: "bg-stone-accent",
    accentText: "text-stone-accent",
    ink: "text-stone-ink",
    border: "border-stone-accent",
    ring: "ring-stone-accent",
    solid: "bg-stone-solid",
  },
};

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
