"use client";

import { useActionState, useState } from "react";
import { useT } from "@/components/i18n/locale-provider";
import {
  dismissRiskFlagAction,
  markCheckInDoneAction,
  runRiskAssessmentAction,
  updateRiskThresholdsAction,
  type RiskFormState,
} from "@/app/actions/risk";
import type { SuggestionCard } from "@/lib/data/risk";
import { DISMISS_REASONS, DISMISS_WARNING, NOTE_WARNING } from "@/lib/risk/rules";
import {
  BUCKET_ORDER,
  latestScoringLabel,
  scoreNumber,
  suggestionBucket,
  suggestionSummary,
  type SuggestionBucket,
} from "@/lib/risk/suggestion-summary";
import { Alert } from "@/src/components/ui/alert";
import { buttonClass, inputClass, labelClass, secondaryButtonClass } from "./ui";

const initial: RiskFormState = {};

const focusClass =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ink";

// High is the lighter red (blush). Watch is blue. A family-circumstances
// check-in is teal. Below Watch is stone. Not enough data is a plain border
// so it does not share a colour with Below Watch. No yellow, gold, or orange.
const LEVEL_CHIP: Record<SuggestionBucket, string> = {
  high: "border-blush-accent bg-blush-fill text-blush-ink",
  watch: "border-sky-accent bg-sky-fill text-sky-ink",
  "check-in": "border-teal-accent bg-teal-fill text-teal-ink",
  below: "border-stone-accent bg-stone-fill text-stone-ink",
  insufficient: "border-line bg-page text-muted",
};

const LEVEL_NAME: Record<SuggestionBucket, string> = {
  high: "High",
  watch: "Watch",
  "check-in": "Check-in suggested (other reasons)",
  below: "Below Watch",
  insufficient: "Not enough data",
};

const BAR_FILL: Record<SuggestionBucket, string> = {
  high: "bg-blush-accent",
  watch: "bg-sky-accent",
  "check-in": "bg-teal-accent",
  below: "bg-stone-accent",
  insufficient: "bg-line",
};

export function RiskCheckIns({
  watch,
  high,
  suggestions,
  earlier,
  belowWatch: _belowWatch,
}: {
  watch: number;
  high: number;
  // Kept so the page can still pass the count. Those learners are cards now,
  // so the old "not listed" sentence would be wrong.
  belowWatch: number;
  suggestions: SuggestionCard[];
  earlier: SuggestionCard[];
}) {
  void _belowWatch;
  const t = useT();
  const lastRun = latestScoringLabel(suggestions.map((card) => card.scoringDate));
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <header className="flex min-w-0 flex-col gap-3">
        <h1 className="text-2xl font-semibold text-balance text-ink lg:text-3xl">{t("page.checkIns.title")}</h1>
        <div className="rounded-lg border border-line bg-card px-3 py-2 text-base leading-snug text-ink">
          <p>This is an early-support tool. A person decides what to do.</p>
          <p>Nothing happens automatically.</p>
        </div>
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">{lastRun ? `Last run ${lastRun}` : "Last run: no assessment yet"}</p>
          <RiskRunForm />
        </div>
        <details className="rounded-lg border border-line bg-page px-3 py-2">
          <summary className={`cursor-pointer text-base font-medium text-ink ${focusClass}`}>
            How this score is used
          </summary>
          <div className="mt-2 flex flex-col gap-2 text-base text-ink">
            <p>
              It uses attendance, assignment, and grade records to suggest when a person may want to check in. It does
              not predict that a learner will leave, and it is not a diagnosis.
            </p>
            <p>
              This reads attendance, assignment, and grade records for your center and asks the scoring service for a
              supportive check-in score. It does not run by itself.
            </p>
            <p>An absence marked family circumstances does not raise the score.</p>
          </div>
        </details>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-ink">
          <p>
            Watch {watch} · High {high}
          </p>
          <LevelSettings watch={watch} high={high} />
        </div>
      </header>
      <SuggestionList suggestions={suggestions} watch={watch} high={high} />
      {earlier.length > 0 ? (
        <details className="rounded-lg border border-line bg-card px-3 py-2">
          <summary className={`cursor-pointer text-lg font-semibold text-ink ${focusClass}`}>Earlier results</summary>
          <p className="mt-2 text-base text-ink">
            Older scores stay here when a new assessment is run. They are not replaced, and a finished check-in is not
            cleared.
          </p>
          <ul className="mt-3 flex flex-col gap-3">
            {earlier.map((card) => (
              <ResultCard key={card.id} card={card} watch={watch} high={high} historical />
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function SuggestionList({
  suggestions,
  watch,
  high,
}: {
  suggestions: SuggestionCard[];
  watch: number;
  high: number;
}) {
  const [filter, setFilter] = useState<SuggestionBucket | "all">("all");
  const [showInsufficient, setShowInsufficient] = useState(false);
  const counts = Object.fromEntries(BUCKET_ORDER.map((bucket) => [bucket, 0])) as Record<SuggestionBucket, number>;
  for (const card of suggestions) counts[suggestionBucket(card)] += 1;
  const visible = suggestions.filter((card) => filter === "all" || suggestionBucket(card) === filter);
  const grouped = BUCKET_ORDER.map((bucket) => ({
    bucket,
    cards: visible.filter((card) => suggestionBucket(card) === bucket).sort((a, b) => a.nickname.localeCompare(b.nickname)),
  }));
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <h2 className="sr-only">Suggestions</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter suggestions">
        {BUCKET_ORDER.map((bucket) => (
          <button
            key={bucket}
            type="button"
            aria-pressed={filter === bucket}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm font-medium ${LEVEL_CHIP[bucket]} ${focusClass} ${filter === bucket ? "ring-2 ring-ink ring-offset-2 ring-offset-page" : ""}`}
            onClick={() => setFilter((current) => (current === bucket ? "all" : bucket))}
          >
            {LEVEL_NAME[bucket]}
            <span className="tabular-nums">{counts[bucket]}</span>
          </button>
        ))}
      </div>
      {suggestions.length === 0 ? <p className="text-base text-ink">No check-in suggestions yet.</p> : null}
      {visible.length === 0 && suggestions.length > 0 ? (
        <p className="text-base text-ink">No learners in this group.</p>
      ) : null}
      {grouped.map(({ bucket, cards }) => {
        if (cards.length === 0) return null;
        if (bucket === "insufficient") {
          return (
            <InsufficientRow
              key={bucket}
              cards={cards}
              open={showInsufficient}
              onToggle={() => setShowInsufficient((value) => !value)}
            />
          );
        }
        return (
          <ul key={bucket} className="flex flex-col gap-3">
            {cards.map((card) => (
              <ResultCard key={card.id} card={card} watch={watch} high={high} />
            ))}
          </ul>
        );
      })}
    </section>
  );
}

function InsufficientRow({
  cards,
  open,
  onToggle,
}: {
  cards: SuggestionCard[];
  open: boolean;
  onToggle: () => void;
}) {
  const line =
    cards.length === 1
      ? "1 learner doesn't have enough records yet"
      : `${cards.length} learners don't have enough records yet`;
  return (
    <div className="rounded-lg border border-line bg-card px-3 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-base text-ink">{line}</p>
        <button type="button" className={secondaryButtonClass} aria-expanded={open} onClick={onToggle}>
          {open ? "Hide" : "Show"}
        </button>
      </div>
      {open ? (
        <div className="mt-3 flex flex-col gap-3">
          <ul className="flex flex-col">
            {cards.map((card) => (
              <li key={card.id} className="flex min-w-0 flex-wrap items-baseline justify-between gap-2 border-t border-line py-2">
                <span className="font-medium text-ink">{card.nickname}</span>
                <span className="text-sm text-muted">needs at least 3 records</span>
              </li>
            ))}
          </ul>
          <p className="text-base text-ink">
            There is not enough information for a score. This is not a Watch or High result.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function ResultCard({
  card,
  watch,
  high,
  historical = false,
}: {
  card: SuggestionCard;
  watch: number;
  high: number;
  historical?: boolean;
}) {
  const [why, setWhy] = useState(false);
  const [followUp, setFollowUp] = useState(false);
  const bucket = suggestionBucket(card);
  const summary = suggestionSummary(card.reasons);
  const score = scoreNumber(card.scoreLabel);
  const canFollowUp = !historical && (card.actionable || Boolean(card.note) || Boolean(card.dismissLabel));
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-lg border border-line bg-card px-3 py-3">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 text-lg font-semibold text-balance text-ink">{card.nickname}</h3>
        <span className="inline-flex min-h-8 items-center rounded-full border border-line bg-page px-2 text-sm font-medium text-ink">
          {card.statusLabel}
        </span>
      </div>
      <p>
        <span className={`inline-flex min-h-8 items-center rounded-full border px-2 text-sm font-medium ${LEVEL_CHIP[bucket]}`}>
          {card.levelLabel}
        </span>
      </p>
      <ScoreBar score={score} watch={watch} high={high} bucket={bucket} />
      {summary ? <p className="text-base text-ink">{summary}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={secondaryButtonClass}
          aria-expanded={why}
          onClick={() => setWhy((open) => !open)}
        >
          Why this suggestion?
        </button>
        {canFollowUp ? (
          <button
            type="button"
            className={secondaryButtonClass}
            aria-expanded={followUp}
            onClick={() => setFollowUp((open) => !open)}
          >
            Record follow-up
          </button>
        ) : null}
      </div>
      {why ? (
        <div className="flex flex-col gap-2 text-base text-ink">
          <p>Scored {card.scoringDate}</p>
          {card.checkInSuggested ? (
            <p>
              A supportive check-in is suggested because an absence was marked family circumstances. That mark does not
              raise the score.
            </p>
          ) : null}
          {card.reasons.length > 0 ? (
            <ul className="flex list-disc flex-col gap-2 pl-5">
              {card.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {followUp && !historical ? (
        <div className="flex flex-col gap-3">
          {card.dismissLabel ? <p className="text-base text-ink">Reason: {card.dismissLabel}</p> : null}
          {card.note ? <p className="text-base text-ink">Operational note: {card.note}</p> : null}
          {card.actionable ? <SuggestionActions flagId={card.id} /> : null}
        </div>
      ) : null}
    </li>
  );
}

function ScoreBar({
  score,
  watch,
  high,
  bucket,
}: {
  score: number | null;
  watch: number;
  high: number;
  bucket: SuggestionBucket;
}) {
  const width = score === null ? 0 : Math.min(100, Math.max(0, score));
  const label =
    score === null
      ? "No score"
      : `Score ${score} of 100. Watch is ${watch}. High is ${high}.`;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="relative h-2 min-w-0 flex-1 rounded-full bg-chip" role="img" aria-label={label}>
        <div className={`h-full rounded-full ${BAR_FILL[bucket]}`} style={{ width: `${width}%` }} />
        <span
          aria-hidden="true"
          className="absolute top-[-4px] h-4 w-0.5 bg-sky-accent"
          style={{ left: `${Math.min(100, Math.max(0, watch))}%` }}
        />
        <span
          aria-hidden="true"
          className="absolute top-[-4px] h-4 w-0.5 bg-blush-accent"
          style={{ left: `${Math.min(100, Math.max(0, high))}%` }}
        />
      </div>
      <span className="shrink-0 text-sm tabular-nums text-muted">{score === null ? "No score" : score}</span>
    </div>
  );
}

function LevelSettings({ watch, high }: { watch: number; high: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-w-0">
      <button
        type="button"
        className={`text-base font-medium text-ink underline underline-offset-2 ${focusClass}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        Change
      </button>
      {open ? <ThresholdForm watch={watch} high={high} /> : null}
    </div>
  );
}

function RiskRunForm() {
  // One key per click. A second tap while the request is running reuses it,
  // so a weak connection cannot save two copies. A finished run gets a new key.
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useActionState(async (prev: RiskFormState, formData: FormData) => {
    const result = await runRiskAssessmentAction(prev, formData);
    if (result.complete) setKey(crypto.randomUUID());
    return result;
  }, initial);
  return (
    <form action={action} className="flex min-w-0 flex-col gap-2">
      <input type="hidden" name="idempotencyKey" value={key} />
      <button className={buttonClass} type="submit" disabled={pending}>
        {pending ? "Running the risk assessment…" : "Run risk assessment"}
      </button>
      <FormStatus state={state} />
    </form>
  );
}

function ThresholdForm({ watch, high }: { watch: number; high: number }) {
  const [state, action, pending] = useActionState(updateRiskThresholdsAction, initial);
  return (
    <form action={action} className="mt-2 flex min-w-0 max-w-sm flex-col gap-3">
      <p className="text-base text-ink">
        These levels decide the label after the score is calculated. They do not change how attendance, missing work,
        or grade trend are counted. The starting levels are Watch 40 and High 70.
      </p>
      <label className={labelClass}>
        Watch
        <input className={inputClass} name="watch" type="number" min={0} max={100} required defaultValue={watch} />
      </label>
      <label className={labelClass}>
        High
        <input className={inputClass} name="high" type="number" min={0} max={100} required defaultValue={high} />
      </label>
      <button className={secondaryButtonClass} type="submit" disabled={pending}>
        {pending ? "Saving levels…" : "Save levels"}
      </button>
      <FormStatus state={state} />
    </form>
  );
}

function SuggestionActions({ flagId }: { flagId: string }) {
  return (
    <div className="flex flex-col gap-4">
      <CheckInForm flagId={flagId} />
      <DismissForm flagId={flagId} />
    </div>
  );
}

function CheckInForm({ flagId }: { flagId: string }) {
  const [state, action, pending] = useActionState(markCheckInDoneAction, initial);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="flagId" value={flagId} />
      <label className={labelClass}>
        Operational note
        <input className={inputClass} name="note" maxLength={160} />
      </label>
      <p className="text-base text-ink">{NOTE_WARNING}</p>
      <button className={buttonClass} type="submit" disabled={pending}>
        {pending ? "Saving…" : "Check-in done"}
      </button>
      <FormStatus state={state} />
    </form>
  );
}

function DismissForm({ flagId }: { flagId: string }) {
  const [state, action, pending] = useActionState(dismissRiskFlagAction, initial);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="flagId" value={flagId} />
      <label className={labelClass}>
        Dismiss reason
        <select className={inputClass} name="reason" required defaultValue="">
          <option value="" disabled>
            Choose a reason
          </option>
          {DISMISS_REASONS.map((reason) => (
            <option key={reason.value} value={reason.value}>
              {reason.label}
            </option>
          ))}
        </select>
      </label>
      <p className="text-base text-ink">{DISMISS_WARNING}</p>
      <button className={secondaryButtonClass} type="submit" disabled={pending}>
        {pending ? "Saving…" : "Dismiss"}
      </button>
      <FormStatus state={state} />
    </form>
  );
}

function FormStatus({ state }: { state: RiskFormState }) {
  return (
    <>
      {state.error ? (
        <Alert variant="error" title="Not saved">
          {state.error}
        </Alert>
      ) : null}
      {state.message ? (
        <Alert variant="success" title="Saved">
          {state.message}
        </Alert>
      ) : null}
    </>
  );
}
