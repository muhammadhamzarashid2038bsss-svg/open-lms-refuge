"use server";

import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/actor";
import { assignTeacherToUnstaffedSection, reassignSectionTeacher } from "@/lib/data/handoff";

export async function reassignSectionAction(formData: FormData): Promise<void> {
  const actor = await getActor();
  if (!actor) redirect("/");
  const home = actor.role === "ADMIN" ? "/admin" : "/director";
  const raw = String(formData.get("assignment") ?? "");
  const [offeringId, outgoingTeacherId] = raw.split("|");
  const incomingRaw = String(formData.get("incomingTeacherId") ?? "").trim();
  const result = await reassignSectionTeacher(actor, {
    offeringId: offeringId ?? "",
    outgoingTeacherId: outgoingTeacherId ?? "",
    incomingTeacherId: incomingRaw.length > 0 ? incomingRaw : null,
  });
  if (result.status === "saved") {
    const notice = result.sameDayAccess
      ? "The handoff report is ready. This assignment started today, so the outgoing teacher still has this subject through the end of this UTC day."
      : "The handoff report is ready for the recipient.";
    redirect(`${home}?notice=${encodeURIComponent(notice)}`);
  }
  if (result.status === "unchanged") {
    redirect(`${home}?notice=${encodeURIComponent("No handoff was created because that assignment did not change.")}`);
  }
  if (result.status === "invalid") redirect(`${home}?notice=${encodeURIComponent(result.message)}`);
  redirect(home);
}

export async function assignUnstaffedSectionAction(formData: FormData): Promise<void> {
  const actor = await getActor();
  if (!actor) redirect("/");
  const home = actor.role === "ADMIN" ? "/admin" : "/director";
  const raw = String(formData.get("assignment") ?? "");
  const [offeringId, teacherId] = raw.split("|");
  const result = await assignTeacherToUnstaffedSection(actor, {
    offeringId: offeringId ?? "",
    teacherId: teacherId ?? "",
  });
  if (result.status === "saved") {
    redirect(`${home}?notice=${encodeURIComponent(
      "The teacher is assigned to that subject from today. No new handoff report was created.",
    )}`);
  }
  if (result.status === "invalid") redirect(`${home}?notice=${encodeURIComponent(result.message)}`);
  redirect(home);
}
