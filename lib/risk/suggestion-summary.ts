// Display-only reading of the sentences the scoring service already stored.
// It does not recalculate a score. A phrase that is not present is left out.

import type { SuggestionCard } from "../data/risk";

export type SuggestionBucket = "high" | "watch" | "check-in" | "below" | "insufficient";

export const BUCKET_ORDER: SuggestionBucket[] = ["high", "watch", "check-in", "below", "insufficient"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function suggestionBucket(card: Pick<SuggestionCard, "level" | "checkInSuggested">): SuggestionBucket {
  if (card.level === "HIGH") return "high";
  if (card.level === "WATCH") return "watch";
  // Family-circumstances check-ins that are not already High or Watch.
  if (card.checkInSuggested) return "check-in";
  if (card.level === "NONE") return "below";
  return "insufficient";
}

export function suggestionSummary(reasons: string[]): string {
  const parts: string[] = [];
  for (const reason of reasons) {
    const absence = /weighs ([0-9]+(?:\.[0-9]+)?)/.exec(reason);
    if (absence?.[1]) parts.push(`Absence run ${absence[1]}`);
    const missing = /(\d+) of (\d+) expected assignments have no work/.exec(reason);
    if (missing?.[1] && missing[2]) parts.push(`${missing[1]} of ${missing[2]} files missing`);
    const grades = /earliest grades is ([0-9]+(?:\.[0-9]+)?) and the middle of the three latest grades is ([0-9]+(?:\.[0-9]+)?)/.exec(
      reason,
    );
    if (grades?.[1] && grades[2]) parts.push(`Grades from ${grades[1]} to ${grades[2]}`);
  }
  return parts.join(". ");
}

export function scoreNumber(scoreLabel: string): number | null {
  if (!/^\d+(?:\.\d+)?$/.test(scoreLabel.trim())) return null;
  const value = Number(scoreLabel);
  if (!Number.isFinite(value)) return null;
  return value;
}

/// The newest "14 Dec 2026" label already stored on a card. Unreadable
/// labels are skipped rather than shown as a guessed day.
export function latestScoringLabel(labels: string[]): string | null {
  let best: { time: number; label: string } | null = null;
  for (const label of labels) {
    const match = /^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/.exec(label.trim());
    if (!match?.[1] || !match[2] || !match[3]) continue;
    const month = MONTHS.indexOf(match[2]);
    const day = Number(match[1]);
    const year = Number(match[3]);
    if (month < 0 || day < 1 || day > 31) continue;
    const time = Date.UTC(year, month, day);
    if (!best || time > best.time) best = { time, label: label.trim() };
  }
  return best?.label ?? null;
}
