"use client";

import { useState } from "react";
import type { RoleName } from "@/lib/auth/permissions";
import { roleLabel } from "@/lib/navigation";
import { Palette } from "lucide-react";
import { PasswordInput } from "@/components/password-input";
import { WeekBoard } from "@/components/week-board";
import { WorkToDoCard } from "@/components/work-to-do";
import type { WeekBoardSession } from "@/lib/lms/week-board";
import type { WorkSource } from "@/lib/lms/work-to-do";
import {
  Alert,
  AppShell,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  fieldClass,
  FormField,
  PageHeader,
  PALETTE_SWATCHES,
  ROLE_TONE,
  WelcomeBanner,
  WidgetCard,
  toneClasses,
  type StatusVariant,
  type Tone,
} from "@/src/components/ui";
import { cx } from "@/src/components/ui/tones";

const ROLES: RoleName[] = ["STUDENT", "TEACHER", "CENTER_DIRECTOR", "ADMIN"];

const NAMES: Record<RoleName, string> = {
  STUDENT: "Demo learner",
  TEACHER: "Demo teacher",
  CENTER_DIRECTOR: "Demo director",
  ADMIN: "Demo administrator",
  PARENT: "Demo parent",
};

const FAMILY: Record<(typeof PALETTE_SWATCHES)[number], string> = {
  blush: "Red",
  peach: "Orange",
  mint: "Green",
  teal: "Green, same family as mint",
  sky: "Blue",
  lavender: "Violet",
  pink: "Pink",
  stone: "Cool grey",
};

function ToneSwatch({ tone }: { tone: Tone }) {
  const colors = toneClasses[tone];
  return (
    <div className={cx("flex min-w-28 flex-col gap-2 rounded-xl border p-3", colors.fill, colors.border)}>
      <span className={cx("h-2 w-10 rounded-full", colors.accentBg)} />
      <span className={cx("text-sm font-semibold", colors.ink)}>{tone}</span>
      {tone in FAMILY ? <span className={cx("text-xs", colors.ink)}>{FAMILY[tone as keyof typeof FAMILY]}</span> : null}
    </div>
  );
}

const STATUSES: StatusVariant[] = ["error", "warning", "success", "info"];

const SAMPLE_NOW = "2026-12-02T08:00:00.000Z";

const SAMPLE_WORK: WorkSource[] = [
  {
    id: "work-map",
    title: "Map sketch",
    sectionName: "Afternoon Group",
    courseTitle: "English",
    dueAt: "2026-11-28T16:00:00.000Z",
    submitted: false,
  },
  {
    id: "work-story",
    title: "Read the short story",
    sectionName: "Morning Group",
    courseTitle: "English",
    dueAt: "2026-12-02T16:00:00.000Z",
    submitted: false,
  },
  {
    id: "work-tables",
    title: "Times table sheet",
    sectionName: "Morning Group",
    courseTitle: "Number sense",
    dueAt: "2026-12-03T16:00:00.000Z",
    submitted: false,
  },
  {
    id: "work-photo",
    title: "Photo of the exercise",
    sectionName: "Morning Group",
    courseTitle: "Number sense",
    dueAt: "2026-12-04T16:00:00.000Z",
    submitted: false,
  },
  {
    id: "work-notes",
    title: "Listening notes",
    sectionName: "Afternoon Group",
    courseTitle: "English",
    dueAt: null,
    submitted: false,
  },
  {
    id: "work-sent",
    title: "Already sent practice",
    sectionName: "Morning Group",
    courseTitle: "English",
    dueAt: "2026-12-01T16:00:00.000Z",
    submitted: true,
  },
];

const LONG_TASK = "A very long assignment title that should stay on one line and not wrap onto a second line";
const LONG_SECTION = "Morning literacy group with a long section name";
const LONG_COURSE = "Number sense and everyday maths for the week";

function kitWork(count: number): WorkSource[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `kit-${count}-${index}`,
    title: index === 0 ? LONG_TASK : `Practice ${index + 1}`,
    sectionName: LONG_SECTION,
    courseTitle: LONG_COURSE,
    dueAt:
      index === 1
        ? null
        : index === 0
          ? "2026-11-01T16:00:00.000Z"
          : index === 2
            ? "2026-12-04T16:00:00.000Z"
            : `2026-12-${String(Math.min(28, 10 + index)).padStart(2, "0")}T16:00:00.000Z`,
    submitted: false,
  }));
}

const SAMPLE_WEEK: WeekBoardSession[] = [
  { id: "class-mon", courseKey: "english", courseName: "English", startTime: "09:00", weekday: "MONDAY", detail: "Morning Group" },
  { id: "class-wed", courseKey: "english", courseName: "English", startTime: "11:00", weekday: "WEDNESDAY", detail: "Morning Group" },
  { id: "class-fri", courseKey: "numbers", courseName: "Number sense", startTime: "14:00", weekday: "FRIDAY", detail: "Afternoon Group" },
  { id: "class-sat", courseKey: "english", courseName: "English", startTime: "10:00", weekday: "SATURDAY", detail: "Morning Group" },
];

export function UiKitScreen() {
  const [role, setRole] = useState<RoleName>("TEACHER");
  const [askSwitch, setAskSwitch] = useState(false);
  const [askSignOut, setAskSignOut] = useState(false);
  const [noted, setNoted] = useState<string | null>(null);

  return (
    <AppShell role={role} userName={NAMES[role]} onSignOut={() => setAskSignOut(true)}>
      <div className="flex flex-col gap-8">
        <PageHeader
          title="Interface kit"
          breadcrumbs={[{ href: "/dev/ui-kit", label: "Development" }, { label: "Interface kit" }]}
        />
        <p className="max-w-3xl text-lg leading-7 text-ink">
          Development preview of the shared frame. The menu uses the same routes as the live app. This page does not
          sign anyone in, and it is not part of the public site.
        </p>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold text-ink">Role frame</h2>
          <p className="text-lg leading-7 text-muted">
            Each role has its own accent. The sidebar appears from 1024px wide. On a phone, open the menu button.
          </p>
          <div className="flex flex-wrap gap-2">
            {ROLES.map((item) => (
              <Button key={item} variant={item === role ? "primary" : "secondary"} onClick={() => setRole(item)}>
                {roleLabel(item)}
              </Button>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold text-ink">Alerts</h2>
          {STATUSES.map((variant) => (
            <Alert key={variant} variant={variant} title={variant === "error" ? "Not saved" : variant === "warning" ? "Check this" : variant === "success" ? "Saved" : "Note"}>
              {variant === "error"
                ? "The email or password is not right."
                : variant === "warning"
                  ? "Homework saved on this phone could not be counted."
                  : variant === "success"
                    ? "The new PIN is saved."
                    : "A person decides what to do with a check-in suggestion."}
            </Alert>
          ))}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold text-ink">Badges</h2>
          <div className="flex flex-wrap gap-2">
            {ROLES.map((item) => (
              <Badge key={item} tone={ROLE_TONE[item]}>
                {roleLabel(item)}
              </Badge>
            ))}
            {STATUSES.map((variant) => (
              <Badge key={variant} variant={variant}>
                {variant}
              </Badge>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold text-ink">Buttons</h2>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button variant="primary">Save</Button>
            <Button variant="secondary">Cancel</Button>
            <Button variant="danger" onClick={() => setAskSwitch(true)}>
              Switch off
            </Button>
            <Button variant="primary" disabled>
              Saving…
            </Button>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold text-ink">Banners</h2>
          {ROLES.map((item) => (
            <WelcomeBanner key={item} role={item} name={NAMES[item]} lede="A preview of this role's greeting." />
          ))}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold text-ink">Colours</h2>
          <p className="max-w-prose text-base leading-6 text-ink">
            Blush, peach, green, sky, lavender, pink, and stone. Mint and teal are one green family. Warning alerts stay
            amber, and error alerts stay red with a thick bar.
          </p>
          <div className="swatch-light rounded-2xl bg-page p-4">
            <h3 className="mb-3 text-base font-semibold text-ink">Light</h3>
            <div className="flex flex-wrap gap-3">
              {PALETTE_SWATCHES.map((tone) => (
                <ToneSwatch key={`light-${tone}`} tone={tone} />
              ))}
            </div>
          </div>
          <div className="dark rounded-2xl bg-page p-4">
            <h3 className="mb-3 text-base font-semibold text-ink">Dark</h3>
            <div className="flex flex-wrap gap-3">
              {PALETTE_SWATCHES.map((tone) => (
                <ToneSwatch key={`dark-${tone}`} tone={tone} />
              ))}
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold text-ink">Cards</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {PALETTE_SWATCHES.map((tone) => (
              <WidgetCard key={tone} tone={tone} title={tone} icon={Palette}>
                Light fill, a stronger bar, and dark text that stays readable on a bright phone.
              </WidgetCard>
            ))}
          </div>
        </section>

        <section id="learner-home" className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold text-ink">Learner home</h2>
          <p className="text-lg leading-7 text-muted">
            Sample classes and homework. On a wide screen the greeting and the work list share the first row. This week
            is the full width. Nothing here is a real learner.
          </p>
          <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-3 lg:items-stretch">
            <div className="flex min-w-0 lg:col-span-2 lg:h-full">
              <WelcomeBanner role="STUDENT" name={NAMES.STUDENT} lede="Your classes and files for this centre." />
            </div>
            <div className="min-w-0 lg:col-span-1">
              <WorkToDoCard
                items={SAMPLE_WORK}
                timeZone="UTC"
                nowIso={SAMPLE_NOW}
                tone="lavender"
                seeAllHref="#homework"
                waitingAssignmentIds={["work-photo"]}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[1, 3, 4, 10].map((count) => (
              <div key={count} className="min-w-0">
                <p className="mb-2 text-sm text-muted">
                  {count} {count === 1 ? "assignment" : "assignments"}
                </p>
                <WorkToDoCard
                  items={kitWork(count)}
                  timeZone="UTC"
                  nowIso={SAMPLE_NOW}
                  tone="lavender"
                  seeAllHref="#homework"
                  waitingAssignmentIds={count >= 3 ? [`kit-${count}-2`] : []}
                />
              </div>
            ))}
          </div>
          <WeekBoard
            sessions={SAMPLE_WEEK}
            weekOf="2026-11-30"
            timeZone="UTC"
            previousHref="#previous-week"
            nextHref="#next-week"
            nowIso={SAMPLE_NOW}
            todayHref="#today"
            roleTone="sky"
          />
        </section>

        <section className="flex max-w-xl flex-col gap-4">
          <h2 className="text-xl font-semibold text-ink">Fields</h2>
          <FormField id="centre-code" label="Centre code">
            <input className={fieldClass} name="centre-code" defaultValue="DEMO" />
          </FormField>
          <FormField id="learner-code" label="Learner code" error="Enter the learner code from the card.">
            <input className={fieldClass} name="learner-code" />
          </FormField>
          <FormField id="kit-password" label="Password">
            <PasswordInput id="kit-password" name="kit-password" autoComplete="current-password" />
          </FormField>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold text-ink">Empty</h2>
          <EmptyState
            title="No open conflict is waiting"
            action={
              <Button variant="secondary" onClick={() => setNoted("Example action. Nothing was opened.")}>
                Example action
              </Button>
            }
          >
            When a list has nothing in it, this block explains that in plain words.
          </EmptyState>
        </section>

        <section className="dark flex flex-col gap-4 rounded-2xl bg-page p-4 text-ink md:p-5">
          <h2 className="text-xl font-semibold text-ink">Dark</h2>
          <p className="text-lg leading-7 text-muted">
            The same pieces on the dark page. System follows the phone. Light and Dark are saved on this device.
          </p>
          <WelcomeBanner role="STUDENT" name={NAMES.STUDENT} lede="Your classes and files for this centre." />
          <FormField id="kit-password-dark" label="Password">
            <PasswordInput id="kit-password-dark" name="kit-password-dark" autoComplete="current-password" />
          </FormField>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {PALETTE_SWATCHES.map((tone) => (
              <WidgetCard key={tone} tone={tone} title={tone} icon={Palette}>
                Deep fill, the same hue, and light text.
              </WidgetCard>
            ))}
          </div>
          {STATUSES.map((variant) => (
            <Alert
              key={variant}
              variant={variant}
              title={variant === "error" ? "Not saved" : variant === "warning" ? "Check this" : variant === "success" ? "Saved" : "Note"}
            >
              {variant === "error"
                ? "The email or password is not right."
                : variant === "warning"
                  ? "Homework saved on this phone could not be counted."
                  : variant === "success"
                    ? "The new PIN is saved."
                    : "A person decides what to do with a check-in suggestion."}
            </Alert>
          ))}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button variant="primary">Save</Button>
            <Button variant="secondary">Cancel</Button>
            <Button variant="danger">Switch off</Button>
          </div>
        </section>

        {noted ? <Alert variant="info" title="Preview only">{noted}</Alert> : null}
      </div>

      <ConfirmDialog
        open={askSwitch}
        title={`Switch off ${NAMES[role]}?`}
        confirmLabel="Switch off"
        danger
        onCancel={() => setAskSwitch(false)}
        onConfirm={() => {
          setAskSwitch(false);
          setNoted("The switch-off question closed. No account was changed.");
        }}
      >
        They cannot sign in, and an open session is closed. Their records stay. That person receives one handoff report
        for each class and is added to those classes so they can open it. Their old class assignments are closed and
        are not opened again if the account is switched back on. This preview does not change an account.
      </ConfirmDialog>
      <ConfirmDialog
        open={askSignOut}
        title="Sign out?"
        confirmLabel="Sign out"
        danger
        onCancel={() => setAskSignOut(false)}
        onConfirm={() => {
          setAskSignOut(false);
          setNoted("Sign out on this preview does not end a real session.");
        }}
      >
        Use Sign out before handing a shared phone to someone else. This preview does not end a session.
      </ConfirmDialog>
    </AppShell>
  );
}
