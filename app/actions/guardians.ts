"use server";

import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/actor";
import { createParentAccount, linkGuardianChild, revokeGuardianLink } from "@/lib/data/guardians";
import type { MessageKey } from "@/lib/i18n/messages-en";

export type GuardianFormState = { errorKey?: MessageKey; messageKey?: MessageKey };

const INVALID: Record<string, MessageKey> = {
  password: "guardian.passwordShort",
  mismatch: "guardian.passwordMismatch",
  email: "guardian.emailInvalid",
  used: "guardian.emailUsed",
};

const SAVED: Record<string, MessageKey> = {
  created: "guardian.created",
  linked: "guardian.linked",
  relinked: "guardian.relinked",
  already: "guardian.already",
  revoked: "guardian.revoked",
};

async function actorOrRedirect() {
  const actor = await getActor();
  if (!actor) redirect("/");
  return actor;
}

export async function createParentAction(_prev: GuardianFormState, formData: FormData): Promise<GuardianFormState> {
  const actor = await actorOrRedirect();
  const result = await createParentAccount(
    actor,
    String(formData.get("email") ?? ""),
    String(formData.get("password") ?? ""),
    String(formData.get("confirm") ?? ""),
    String(formData.get("name") ?? ""),
  );
  if (result.status === "invalid") return { errorKey: INVALID[result.message] ?? "guardian.hidden" };
  if (result.status === "hidden") return { errorKey: "guardian.hidden" };
  return { messageKey: SAVED[result.notice] ?? "guardian.created" };
}

export async function linkGuardianAction(_prev: GuardianFormState, formData: FormData): Promise<GuardianFormState> {
  const actor = await actorOrRedirect();
  const result = await linkGuardianChild(actor, String(formData.get("parentId") ?? ""), String(formData.get("learnerId") ?? ""));
  if (result.status !== "saved") return { errorKey: "guardian.hidden" };
  return { messageKey: SAVED[result.notice] ?? "guardian.hidden" };
}

export async function revokeGuardianAction(_prev: GuardianFormState, formData: FormData): Promise<GuardianFormState> {
  const actor = await actorOrRedirect();
  const result = await revokeGuardianLink(actor, String(formData.get("linkId") ?? ""));
  if (result.status !== "saved") return { errorKey: "guardian.hidden" };
  return { messageKey: "guardian.revoked" };
}
