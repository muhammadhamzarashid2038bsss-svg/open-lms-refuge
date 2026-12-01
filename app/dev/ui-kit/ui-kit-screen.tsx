"use client";

import { useState } from "react";
import type { RoleName } from "@/lib/auth/permissions";
import { roleLabel } from "@/lib/navigation";
import { Palette } from "lucide-react";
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
  ROLE_TONE,
  WelcomeBanner,
  WidgetCard,
  type StatusVariant,
  type Tone,
} from "@/src/components/ui";

const ROLES: RoleName[] = ["STUDENT", "TEACHER", "CENTER_DIRECTOR", "ADMIN"];

const NAMES: Record<RoleName, string> = {
  STUDENT: "Demo learner",
  TEACHER: "Demo teacher",
  CENTER_DIRECTOR: "Demo director",
  ADMIN: "Demo administrator",
};

const TONES: Tone[] = ["lavender", "sky", "mint", "peach", "butter", "rose", "teal"];

const STATUSES: StatusVariant[] = ["error", "warning", "success", "info"];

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
          <h2 className="text-xl font-semibold text-ink">Cards</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {TONES.map((tone) => (
              <WidgetCard key={tone} tone={tone} title={tone} icon={Palette}>
                Light fill, a stronger bar, and dark text that stays readable on a bright phone.
              </WidgetCard>
            ))}
          </div>
        </section>

        <section className="flex max-w-xl flex-col gap-4">
          <h2 className="text-xl font-semibold text-ink">Fields</h2>
          <FormField id="centre-code" label="Centre code">
            <input className={fieldClass} name="centre-code" defaultValue="DEMO" />
          </FormField>
          <FormField id="learner-code" label="Learner code" error="Enter the learner code from the card.">
            <input className={fieldClass} name="learner-code" />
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
