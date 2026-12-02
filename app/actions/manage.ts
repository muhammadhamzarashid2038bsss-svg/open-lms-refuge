"use server";

import { redirect } from "next/navigation";
import type { Semester } from "@/generated/prisma/client";
import { getActor } from "@/lib/auth/actor";
import { homeForRole } from "@/lib/auth/permissions";
import { updateCourse } from "@/lib/data/courses";
import {
  createLearnerGroup,
  enrolLearner,
  updateLearnerGroup,
  withdrawLearner,
} from "@/lib/data/learner-groups";
import {
  assignOfferingTeacher,
  createOffering,
  endOfferingTeacher,
  setOfferingActive,
} from "@/lib/data/offerings";

export type FormState = { error?: string };

async function manager() {
  const actor = await getActor();
  if (!actor) redirect("/");
  if (actor.role !== "CENTER_DIRECTOR" && actor.role !== "ADMIN") {
    redirect(homeForRole(actor.role));
  }
  return actor;
}

export async function updateCourseAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await manager();
  const courseId = String(formData.get("courseId") ?? "");
  const result = await updateCourse(actor, courseId, {
    title: String(formData.get("title") ?? ""),
    code: String(formData.get("code") ?? ""),
    academicYear: Number(formData.get("academicYear") ?? new Date().getFullYear()),
    semester: String(formData.get("semester") ?? "SEMESTER_1") as Semester,
    summary: String(formData.get("summary") ?? "") || null,
  });
  if (!result.ok) return { error: result.message };
  redirect(`/courses/${courseId}`);
}

export async function createGroupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await manager();
  const result = await createLearnerGroup(actor, {
    name: String(formData.get("name") ?? ""),
    centerId: String(formData.get("centerId") ?? "") || null,
  });
  if (!result.ok) return { error: result.message };
  redirect(`/sections/${result.sectionId}`);
}

export async function updateGroupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await manager();
  const sectionId = String(formData.get("sectionId") ?? "");
  const result = await updateLearnerGroup(actor, sectionId, String(formData.get("name") ?? ""));
  if (!result.ok) return { error: result.message };
  redirect(`/sections/${sectionId}`);
}

export async function enrolLearnerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await manager();
  const sectionId = String(formData.get("sectionId") ?? "");
  const result = await enrolLearner(actor, sectionId, String(formData.get("learnerId") ?? ""));
  if (!result.ok) return { error: result.message };
  redirect(`/sections/${sectionId}`);
}

export async function withdrawLearnerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await manager();
  const sectionId = String(formData.get("sectionId") ?? "");
  const result = await withdrawLearner(actor, sectionId, String(formData.get("learnerId") ?? ""));
  if (!result.ok) return { error: result.message };
  redirect(`/sections/${sectionId}`);
}

export async function createOfferingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await manager();
  const result = await createOffering(actor, {
    courseId: String(formData.get("courseId") ?? ""),
    sectionId: String(formData.get("sectionId") ?? ""),
  });
  if (!result.ok) return { error: result.message };
  redirect(`/offerings/${result.offeringId}`);
}

export async function setOfferingActiveAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await manager();
  const offeringId = String(formData.get("offeringId") ?? "");
  const active = String(formData.get("active") ?? "") === "true";
  const result = await setOfferingActive(actor, offeringId, active);
  if (!result.ok) return { error: result.message };
  redirect(`/offerings/${offeringId}`);
}

export async function assignTeacherAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await manager();
  const offeringId = String(formData.get("offeringId") ?? "");
  const result = await assignOfferingTeacher(actor, {
    offeringId,
    teacherId: String(formData.get("teacherId") ?? ""),
    startsOn: String(formData.get("startsOn") ?? ""),
  });
  if (!result.ok) return { error: result.message };
  redirect(`/offerings/${offeringId}`);
}

export async function endTeacherAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await manager();
  const offeringId = String(formData.get("offeringId") ?? "");
  const result = await endOfferingTeacher(actor, {
    assignmentId: String(formData.get("assignmentId") ?? ""),
    endsOn: String(formData.get("endsOn") ?? ""),
  });
  if (!result.ok) return { error: result.message };
  redirect(`/offerings/${offeringId}`);
}
