"use client";

import { useRouter } from "next/navigation";
import { useT } from "@/components/i18n/locale-provider";
import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import {
  createCourseAction,
  createResourceAction,
  deleteResourceAction,
  type FormState,
} from "@/app/actions/courses";
import { updateCourseAction } from "@/app/actions/manage";
import { sha256Hex } from "@/lib/device/sha256";
import { RESOURCE_TYPES, resourceTypeLabel } from "@/lib/lms/resources";
import { MP3_MIME, MP3_MAX_BYTES, PDF_MIME, PDF_MAX_BYTES, sniffCourseMime } from "@/lib/storage/course-file-rules";
import { Alert } from "@/src/components/ui/alert";
import { ConfirmDialog } from "@/src/components/ui/confirm-dialog";
import { FormField } from "@/src/components/ui/form-field";
import { FormActions, FormCard, FormFields } from "@/src/components/ui/card";
import { buttonClass, inputClass, labelClass } from "./ui";

const initial: FormState = {};

export function CreateCourseForm({
  defaultYear,
  centres,
}: {
  defaultYear: number;
  centres: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(createCourseAction, initial);
  const t = useT();
  return (
    <FormCard action={action}>
      <h2 className="text-xl font-semibold">{t("course.new")}</h2>
      <p className="text-base leading-6 text-zinc-700">{t("course.newLede")}</p>
      <FormFields>
        {centres.length > 1 ? (
          <label className={labelClass}>
            {t("course.centre")}
            <select className={inputClass} name="centerId" required defaultValue={centres[0]?.id}>
              {centres.map((centre) => (
                <option key={centre.id} value={centre.id}>
                  {centre.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <input type="hidden" name="centerId" value={centres[0]?.id ?? ""} />
        )}
        <label className={labelClass}>
          {t("course.name")}
          <input className={inputClass} name="title" required minLength={3} />
        </label>
        <label className={labelClass}>
          {t("course.code")}
          <input className={inputClass} name="code" required minLength={2} maxLength={12} placeholder="ENG-101" />
        </label>
        <label className={labelClass}>
          {t("course.year")}
          <input className={inputClass} name="academicYear" type="number" required defaultValue={defaultYear} />
        </label>
        <label className={labelClass}>
          {t("course.semester")}
          <select className={inputClass} name="semester" defaultValue="SEMESTER_1">
            <option value="SEMESTER_1">{t("course.semester1")}</option>
            <option value="SEMESTER_2">{t("course.semester2")}</option>
          </select>
        </label>
        <label className={labelClass}>
          {t("course.summary")}
          <input className={inputClass} name="summary" maxLength={500} />
        </label>
      </FormFields>
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      <FormActions>
        <button className={buttonClass} type="submit" disabled={pending}>
          {pending ? t("common.saving") : t("course.create")}
        </button>
      </FormActions>
    </FormCard>
  );
}

export function EditCourseForm({
  course,
}: {
  course: { id: string; title: string; code: string; academicYear: number; semester: string; summary: string | null };
}) {
  const [state, action, pending] = useActionState(updateCourseAction, initial);
  const t = useT();
  return (
    <FormCard action={action}>
      <h2 className="text-xl font-semibold">{t("course.edit")}</h2>
      <input type="hidden" name="courseId" value={course.id} />
      <FormFields>
        <label className={labelClass}>
          {t("course.name")}
          <input className={inputClass} name="title" required minLength={3} defaultValue={course.title} />
        </label>
        <label className={labelClass}>
          {t("course.code")}
          <input className={inputClass} name="code" required minLength={2} maxLength={12} defaultValue={course.code} />
        </label>
        <label className={labelClass}>
          {t("course.year")}
          <input className={inputClass} name="academicYear" type="number" required defaultValue={course.academicYear} />
        </label>
        <label className={labelClass}>
          {t("course.semester")}
          <select className={inputClass} name="semester" defaultValue={course.semester}>
            <option value="SEMESTER_1">{t("course.semester1")}</option>
            <option value="SEMESTER_2">{t("course.semester2")}</option>
          </select>
        </label>
        <label className={labelClass}>
          {t("course.summary")}
          <input className={inputClass} name="summary" maxLength={500} defaultValue={course.summary ?? ""} />
        </label>
      </FormFields>
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      <FormActions>
        <button className={buttonClass} type="submit" disabled={pending}>
          {pending ? t("common.saving") : t("course.save")}
        </button>
      </FormActions>
    </FormCard>
  );
}

type UploadBody = { uploadUrl?: string; uploadToken?: string; stored?: boolean; error?: string };

async function postUpload(path: string, payload: unknown): Promise<{ ok: boolean; body: UploadBody }> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  const body = (await response.json().catch(() => null)) as UploadBody | null;
  return { ok: response.ok, body: body ?? {} };
}

function putFile(url: string, file: File, contentType: string): Promise<boolean> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.send(file);
  });
}

export function AddResourceForm({
  courseId,
  sections,
  allowWholeCourse = true,
  offeringId = null,
}: {
  courseId: string;
  sections: { id: string; name: string }[];
  allowWholeCourse?: boolean;
  offeringId?: string | null;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(createResourceAction, initial);
  const [resourceType, setResourceType] = useState<string>("WEB_LINK");
  const [title, setTitle] = useState("");
  const [sectionId, setSectionId] = useState(allowWholeCourse ? "" : (sections[0]?.id ?? ""));
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileMessage, setFileMessage] = useState<string | null>(null);
  const [filePending, setFilePending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // Set before the first await so a second tap cannot start another upload
  // while the phone is still hashing or waiting for the server check.
  const uploadLock = useRef(false);
  const fileType = resourceType === "PDF" || resourceType === "AUDIO";
  const linkType = resourceType !== "TEXT" && !fileType;
  const fileLimit = resourceType === "AUDIO" ? "20 MB" : "25 MB";
  const fileMime = resourceType === "AUDIO" ? MP3_MIME : PDF_MIME;

  async function uploadFile(form: HTMLFormElement) {
    setFileError(null);
    setFileMessage(null);
    try {
      const chosen = new FormData(form).get("courseFile");
      if (!(chosen instanceof File) || chosen.size < 1) {
        setFileError("Choose a file.");
        return;
      }
      const maxBytes = resourceType === "AUDIO" ? MP3_MAX_BYTES : PDF_MAX_BYTES;
      if (chosen.size > maxBytes) {
        setFileError(
          resourceType === "AUDIO" ? "This MP3 is too large. The limit is 20 MB." : "This PDF is too large. The limit is 25 MB.",
        );
        return;
      }
      setFilePending(true);
      const bytes = new Uint8Array(await chosen.arrayBuffer());
      if (sniffCourseMime(bytes) !== fileMime) {
        setFileError(resourceType === "AUDIO" ? "This file is not an MP3." : "This file is not a PDF.");
        return;
      }
      const checksumSha256 = await sha256Hex(bytes);
      const started = await postUpload("/api/resources/uploads", {
        courseId,
        sectionId: offeringId ? "" : sectionId,
        offeringId: offeringId ?? "",
        title,
        resourceType,
        byteSize: chosen.size,
        checksumSha256,
      });
      const token = started.body.uploadToken ?? "";
      let uploadUrl = started.body.uploadUrl ?? "";
      if (!started.ok || !uploadUrl || !token) {
        setFileError(started.body.error ?? "The file was not uploaded. Try again.");
        return;
      }
      let sent = await putFile(uploadUrl, chosen, fileMime);
      if (!sent) {
        const again = await postUpload("/api/resources/uploads/retry", { uploadToken: token });
        uploadUrl = again.body.uploadUrl ?? "";
        if (!again.ok || !uploadUrl) {
          setFileError(again.body.error ?? "The file was not uploaded. Try again.");
          return;
        }
        sent = await putFile(uploadUrl, chosen, fileMime);
      }
      if (!sent) {
        setFileError("The file was not uploaded. Try again.");
        return;
      }
      const saved = await postUpload("/api/resources/uploads/finalize", { uploadToken: token });
      // The bytes can finish transferring before the server accepts them.
      // Clear the form only after the resource record exists, so the same
      // file is not sent twice by mistake.
      if (!saved.ok || saved.body.stored !== true) {
        setFileError(saved.body.error ?? "The file was not accepted. Try again.");
        return;
      }
      setTitle("");
      if (fileRef.current) fileRef.current.value = "";
      setFileMessage("Material uploaded successfully.");
      router.refresh();
    } catch {
      setFileError("The file was not uploaded. Try again.");
    } finally {
      uploadLock.current = false;
      setFilePending(false);
    }
  }

  return (
    <FormCard
      action={fileType ? undefined : action}
      aria-busy={filePending}
      onSubmit={(event) => {
        if (!fileType) return;
        event.preventDefault();
        if (uploadLock.current) return;
        uploadLock.current = true;
        void uploadFile(event.currentTarget);
      }}
    >
      <h2 className="text-xl font-semibold">Add material</h2>
      <input type="hidden" name="courseId" value={courseId} />
      {offeringId ? <input type="hidden" name="offeringId" value={offeringId} /> : null}
      <label className={labelClass}>
        Title
        <input
          className={inputClass}
          name="title"
          required
          minLength={3}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <label className={labelClass}>
        Type
        <select
          className={inputClass}
          name="resourceType"
          value={resourceType}
          onChange={(event) => {
            setResourceType(event.target.value);
            setFileError(null);
          }}
        >
          {RESOURCE_TYPES.map((type) => (
            <option key={type} value={type}>
              {resourceTypeLabel(type)}
            </option>
          ))}
        </select>
      </label>
      <p className="text-base leading-6 text-zinc-700">
        A PDF can be up to 25 MB. An MP3 can be up to 20 MB. Only MP3 audio is accepted. The file appears in the list
        after the server has checked its size, type, and checksum.
      </p>
      {offeringId ? (
        <p className="text-base leading-6 text-zinc-700">This material is saved for this subject only.</p>
      ) : (
        <label className={labelClass}>
          {allowWholeCourse ? "Section (leave blank for whole course)" : "Section"}
          <select className={inputClass} name="sectionId" value={sectionId} onChange={(event) => setSectionId(event.target.value)}>
            {allowWholeCourse ? <option value="">Whole course</option> : null}
            {sections.map((section) => (
              <option key={section.id} value={section.id}>
                {section.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {fileType ? (
        <FormField
          id="course-file"
          label={resourceType === "AUDIO" ? `MP3 file, up to ${fileLimit}` : `PDF file, up to ${fileLimit}`}
          error={fileError || undefined}
        >
          <input
            ref={fileRef}
            className={inputClass}
            name="courseFile"
            type="file"
            required
            disabled={filePending}
            accept={resourceType === "AUDIO" ? "audio/mpeg,.mp3" : "application/pdf,.pdf"}
          />
        </FormField>
      ) : null}
      {linkType ? (
        <label className={labelClass}>
          Link (https)
          <input className={inputClass} name="externalUrl" type="url" placeholder="https://example.com/lesson" />
        </label>
      ) : null}
      {!fileType && !linkType ? (
        <label className={labelClass}>
          Reading-list text
          <textarea className={`${inputClass} min-h-28 py-2`} name="bodyText" rows={4} required minLength={8} />
        </label>
      ) : null}
      {state.error && !fileType ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      {fileMessage ? <Alert result variant="success" title="Saved">{fileMessage}</Alert> : null}
      {filePending ? <Alert variant="info" title="Uploading">Uploading…</Alert> : null}
      <FormActions>
        <button className={buttonClass} type="submit" disabled={pending || filePending}>
          {filePending ? "Uploading…" : pending ? "Saving…" : "Add material"}
        </button>
      </FormActions>
    </FormCard>
  );
}

export function RemoveResourceForm({
  courseId,
  resourceId,
  title,
}: {
  courseId: string;
  resourceId: string;
  title: string;
}) {
  const [state, action, pending] = useActionState(deleteResourceAction, initial);
  const [confirming, setConfirming] = useState(false);
  // The opening Remove button leaves the page while the question is showing.
  // This points at the button React puts back when the learner backs out.
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusToOpener = useRef(false);
  // A second tap can arrive before React disables the button. This blocks that
  // extra submit without changing the delete action.
  const submitLock = useRef(false);

  useEffect(() => {
    if (!pending) submitLock.current = false;
  }, [pending]);

  useEffect(() => {
    if (confirming || !returnFocusToOpener.current) return;
    returnFocusToOpener.current = false;
    const opener = openerRef.current;
    // The list may already have dropped this material. Focusing a missing
    // button would throw and strand the keyboard user.
    if (!opener?.isConnected) return;
    opener.focus();
  }, [confirming]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (submitLock.current || pending) {
      event.preventDefault();
      return;
    }
    submitLock.current = true;
  }

  function cancel() {
    if (pending) return;
    returnFocusToOpener.current = true;
    setConfirming(false);
  }

  return (
    <>
    <form id={`remove-resource-${resourceId}`} action={action} className="flex flex-col gap-2" onSubmit={onSubmit}>
      <input type="hidden" name="courseId" value={courseId} />
      <input type="hidden" name="resourceId" value={resourceId} />
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      <button
        ref={openerRef}
        className="min-h-12 w-full rounded-lg border-2 border-zinc-400 px-4 text-lg text-zinc-800 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-zinc-950"
        type="button"
        onClick={() => setConfirming(true)}
      >
        Remove
      </button>
    </form>
    <ConfirmDialog
      open={confirming}
      title={`Remove “${title}”?`}
        confirmLabel={pending ? "Removing…" : "Remove"}
        danger
        pending={pending}
        form={`remove-resource-${resourceId}`}
        onCancel={cancel}
        onConfirm={() => undefined}
      >
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      People who use this course will no longer be able to open this material.
    </ConfirmDialog>
    </>
  );
}
