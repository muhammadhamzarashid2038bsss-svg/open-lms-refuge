"use client";

import { useActionState } from "react";
import {
  assignTeacherAction,
  createGroupAction,
  createOfferingAction,
  endTeacherAction,
  enrolLearnerAction,
  setOfferingActiveAction,
  updateGroupAction,
  withdrawLearnerAction,
  type FormState,
} from "@/app/actions/manage";
import { Alert } from "@/src/components/ui/alert";
import { FormActions, FormCard, FormFields } from "@/src/components/ui/card";
import { buttonClass, inputClass, labelClass, secondaryButtonClass } from "./ui";

const initial: FormState = {};

export function CreateGroupForm({ centres }: { centres: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createGroupAction, initial);
  return (
    <FormCard action={action}>
      <h2 className="text-xl font-semibold">New learner group</h2>
      <p className="text-base leading-6 text-zinc-700">
        A group is a set of learners. Creating one does not create a subject. Link a subject afterwards from Offerings.
      </p>
      <FormFields>
        {centres.length > 1 ? (
          <label className={labelClass}>
            Centre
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
          Group name
          <input className={inputClass} name="name" required minLength={2} placeholder="Morning Group" />
        </label>
      </FormFields>
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      <FormActions>
        <button className={buttonClass} type="submit" disabled={pending}>
          {pending ? "Saving…" : "Create group"}
        </button>
      </FormActions>
    </FormCard>
  );
}

export function RenameGroupForm({ sectionId, name }: { sectionId: string; name: string }) {
  const [state, action, pending] = useActionState(updateGroupAction, initial);
  return (
    <FormCard action={action}>
      <h2 className="text-xl font-semibold">Group name</h2>
      <input type="hidden" name="sectionId" value={sectionId} />
      <label className={labelClass}>
        Name
        <input className={inputClass} name="name" required minLength={2} defaultValue={name} />
      </label>
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      <FormActions>
        <button className={secondaryButtonClass} type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save name"}
        </button>
      </FormActions>
    </FormCard>
  );
}

export function EnrolLearnerForm({
  sectionId,
  learners,
}: {
  sectionId: string;
  learners: { id: string; learnerCode: string; displayName: string }[];
}) {
  const [state, action, pending] = useActionState(enrolLearnerAction, initial);
  if (learners.length === 0) {
    return <p className="text-lg">No learner accounts are at this centre yet.</p>;
  }
  return (
    <FormCard action={action}>
      <h2 className="text-xl font-semibold">Add a learner</h2>
      <input type="hidden" name="sectionId" value={sectionId} />
      <label className={labelClass}>
        Learner
        <select className={inputClass} name="learnerId" required defaultValue={learners[0]?.id}>
          {learners.map((learner) => (
            <option key={learner.id} value={learner.id}>
              {learner.displayName} · {learner.learnerCode}
            </option>
          ))}
        </select>
      </label>
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      <FormActions>
        <button className={buttonClass} type="submit" disabled={pending}>
          {pending ? "Saving…" : "Enrol learner"}
        </button>
      </FormActions>
    </FormCard>
  );
}

export function WithdrawLearnerForm({ sectionId, learnerId }: { sectionId: string; learnerId: string }) {
  const [state, action, pending] = useActionState(withdrawLearnerAction, initial);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="sectionId" value={sectionId} />
      <input type="hidden" name="learnerId" value={learnerId} />
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      <button className={secondaryButtonClass} type="submit" disabled={pending}>
        {pending ? "Saving…" : "Withdraw"}
      </button>
    </form>
  );
}

export function CreateOfferingForm({
  courses,
  sections,
  courseId,
  sectionId,
}: {
  courses: { id: string; label: string }[];
  sections: { id: string; label: string }[];
  courseId?: string;
  sectionId?: string;
}) {
  const [state, action, pending] = useActionState(createOfferingAction, initial);
  return (
    <FormCard action={action}>
      <h2 className="text-xl font-semibold">Link a subject to a group</h2>
      <p className="text-base leading-6 text-zinc-700">
        Pick a course that already exists and a learner group that already exists. This does not create either one.
      </p>
      <FormFields>
        <label className={labelClass}>
          Course
          <select className={inputClass} name="courseId" required defaultValue={courseId || courses[0]?.id}>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.label}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Learner group
          <select className={inputClass} name="sectionId" required defaultValue={sectionId || sections[0]?.id}>
            {sections.map((section) => (
              <option key={section.id} value={section.id}>
                {section.label}
              </option>
            ))}
          </select>
        </label>
      </FormFields>
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      <FormActions>
        <button className={buttonClass} type="submit" disabled={pending || courses.length === 0 || sections.length === 0}>
          {pending ? "Saving…" : "Create offering"}
        </button>
      </FormActions>
    </FormCard>
  );
}

export function OfferingStatusForm({ offeringId, active }: { offeringId: string; active: boolean }) {
  const [state, action, pending] = useActionState(setOfferingActiveAction, initial);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="offeringId" value={offeringId} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      <button className={secondaryButtonClass} type="submit" disabled={pending}>
        {pending ? "Saving…" : active ? "Retire this subject" : "Activate this subject"}
      </button>
    </form>
  );
}

export function AssignTeacherForm({
  offeringId,
  teachers,
  defaultDay,
}: {
  offeringId: string;
  teachers: { id: string; displayName: string }[];
  defaultDay: string;
}) {
  const [state, action, pending] = useActionState(assignTeacherAction, initial);
  if (teachers.length === 0) {
    return <p className="text-lg">No active teacher is at this centre yet.</p>;
  }
  return (
    <FormCard action={action}>
      <h2 className="text-xl font-semibold">Assign a teacher</h2>
      <p className="text-base leading-6 text-zinc-700">
        More than one teacher can be assigned at the same time. Assigning someone does not remove anyone else.
      </p>
      <input type="hidden" name="offeringId" value={offeringId} />
      <FormFields>
        <label className={labelClass}>
          Teacher
          <select className={inputClass} name="teacherId" required defaultValue={teachers[0]?.id}>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.displayName}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Starts on
          <input className={inputClass} type="date" name="startsOn" required defaultValue={defaultDay} />
        </label>
      </FormFields>
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      <FormActions>
        <button className={buttonClass} type="submit" disabled={pending}>
          {pending ? "Saving…" : "Assign teacher"}
        </button>
      </FormActions>
    </FormCard>
  );
}

export function EndTeacherForm({
  offeringId,
  assignmentId,
  defaultDay,
}: {
  offeringId: string;
  assignmentId: string;
  defaultDay: string;
}) {
  const [state, action, pending] = useActionState(endTeacherAction, initial);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="offeringId" value={offeringId} />
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <label className={labelClass}>
        Last day
        <input className={inputClass} type="date" name="endsOn" required defaultValue={defaultDay} />
      </label>
      {state.error ? <Alert result variant="error" title="Not saved">{state.error}</Alert> : null}
      <button className={secondaryButtonClass} type="submit" disabled={pending}>
        {pending ? "Saving…" : "End assignment"}
      </button>
    </form>
  );
}
