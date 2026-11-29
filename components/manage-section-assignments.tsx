"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { assignUnstaffedSectionAction, reassignSectionAction } from "@/app/actions/handoff";
import type { ManagedSection } from "@/lib/lms/section-management";
import { sectionAssignmentLabel } from "@/lib/lms/teacher-label";
import { buttonClass, labelClass, secondaryButtonClass } from "./ui";

export function ManageSectionAssignments({
  sections,
  teachers,
  blankHint,
  blankOptionLabel,
}: {
  sections: ManagedSection[];
  teachers: { id: string; name: string; centerId: string }[];
  blankHint: string;
  blankOptionLabel: string;
}) {
  const [sectionId, setSectionId] = useState(sections[0]?.id ?? "");
  const selected = sections.find((section) => section.id === sectionId) ?? sections[0];
  const [outgoingId, setOutgoingId] = useState(selected?.currentTeachers[0]?.id ?? "");
  const currentOutgoing = selected?.currentTeachers.some((teacher) => teacher.id === outgoingId)
    ? outgoingId
    : selected?.currentTeachers[0]?.id ?? "";
  const incoming = teachers.filter((teacher) => teacher.centerId === selected?.centerId && teacher.id !== currentOutgoing);

  function chooseSection(nextId: string) {
    const next = sections.find((section) => section.id === nextId);
    setSectionId(nextId);
    setOutgoingId(next?.currentTeachers[0]?.id ?? "");
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">Manage section assignments</h2>
      <p className="text-lg leading-7">
        Choose a section. If it has no teacher, assigning someone starts today and does not create a handoff report.
        Older assignments and reports stay as they are. If it has a teacher, ending that assignment prepares one
        handoff. {blankHint} If the assignment started today, the outgoing teacher keeps the section until that UTC
        day is over. A teacher who was switched off from this section today cannot take it again until the next UTC day.
      </p>
      {sections.length === 0 ? <p className="text-lg">No sections yet.</p> : null}
      {selected ? (
        <>
          <label className={labelClass}>
            Section
            <select
              className="min-h-12 w-full rounded-lg border-2 border-zinc-950 bg-white px-3 text-lg"
              value={selected.id}
              onChange={(event) => chooseSection(event.target.value)}
            >
              {sections.map((section) => (
                <option key={section.id} value={section.id}>
                  {sectionAssignmentLabel(
                    section.courseTitle,
                    section.sectionName,
                    section.currentTeachers.length,
                    section.centerCode,
                  )}
                </option>
              ))}
            </select>
          </label>
          {selected.currentTeachers.length === 0 ? (
            <form key={selected.id} action={assignUnstaffedSectionAction} className="flex flex-col gap-3">
              <p className="text-lg">No current teacher</p>
              {incoming.length === 0 ? (
                <p className="text-lg">This centre has no active teacher to assign.</p>
              ) : (
                <>
                  <label className={labelClass}>
                    Incoming teacher
                    <select className="min-h-12 w-full rounded-lg border-2 border-zinc-950 bg-white px-3 text-lg" name="assignment" required>
                      {incoming.map((teacher) => (
                        <option key={teacher.id} value={`${selected.id}|${teacher.id}`}>
                          {teacher.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className={buttonClass} type="submit">
                    Assign teacher
                  </button>
                </>
              )}
            </form>
          ) : (
            <ReassignSectionForm
              key={`${selected.id}:${currentOutgoing}`}
              sectionId={selected.id}
              sectionName={selected.sectionName}
              courseTitle={selected.courseTitle}
              teachers={selected.currentTeachers}
              outgoingId={currentOutgoing}
              onOutgoing={setOutgoingId}
              incoming={incoming}
              blankOptionLabel={blankOptionLabel}
            />
          )}
        </>
      ) : null}
    </section>
  );
}

function ReassignSectionForm({
  sectionId,
  sectionName,
  courseTitle,
  teachers,
  outgoingId,
  onOutgoing,
  incoming,
  blankOptionLabel,
}: {
  sectionId: string;
  sectionName: string;
  courseTitle: string;
  teachers: { id: string; name: string }[];
  outgoingId: string;
  onOutgoing: (teacherId: string) => void;
  incoming: { id: string; name: string }[];
  blankOptionLabel: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const questionRef = useRef<HTMLParagraphElement>(null);
  // The opening button leaves the page while the question is showing.
  // This points at the button React puts back when the person backs out.
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusToOpener = useRef(false);
  // A second tap can arrive before the button is disabled. This blocks that
  // extra submit without changing the reassignment action.
  const submitLock = useRef(false);
  const questionId = `reassign-${sectionId}-${outgoingId}`;
  const outgoingName = teachers.find((teacher) => teacher.id === outgoingId)?.name ?? "the current teacher";

  useEffect(() => {
    if (confirming) questionRef.current?.focus();
  }, [confirming]);

  useEffect(() => {
    if (confirming || !returnFocusToOpener.current) return;
    returnFocusToOpener.current = false;
    const opener = openerRef.current;
    if (!opener?.isConnected) return;
    opener.focus();
  }, [confirming]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (submitLock.current || pending) {
      event.preventDefault();
      return;
    }
    submitLock.current = true;
    setPending(true);
  }

  function cancel() {
    if (pending) return;
    returnFocusToOpener.current = true;
    setConfirming(false);
  }

  return (
    <form action={reassignSectionAction} className="flex flex-col gap-3" onSubmit={onSubmit}>
      <div>
        <p className="text-lg font-medium">Current teachers</p>
        <ul className="mt-1 flex flex-col gap-1 text-lg">
          {teachers.map((teacher) => (
            <li key={teacher.id} className="break-words">{teacher.name}</li>
          ))}
        </ul>
      </div>
      {teachers.length > 1 ? (
        <label className={labelClass}>
          Outgoing teacher
          <select
            className="min-h-12 w-full rounded-lg border-2 border-zinc-950 bg-white px-3 text-lg"
            value={outgoingId}
            onChange={(event) => onOutgoing(event.target.value)}
          >
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.name}
              </option>
            ))}
          </select>
          <span className="text-base font-normal leading-6">The handoff covers only the selected assignment.</span>
        </label>
      ) : (
        <p className="break-words text-lg">This transfers the assignment for {teachers[0]?.name}.</p>
      )}
      <input type="hidden" name="assignment" value={`${sectionId}|${outgoingId}`} />
      <label className={labelClass}>
        Incoming teacher
        <select className="min-h-12 w-full rounded-lg border-2 border-zinc-950 bg-white px-3 text-lg" name="incomingTeacherId" defaultValue="">
          <option value="">{blankOptionLabel}</option>
          {incoming.map((teacher) => (
            <option key={teacher.id} value={teacher.id}>
              {teacher.name}
            </option>
          ))}
        </select>
      </label>
      {confirming ? (
        <div
          role="group"
          aria-labelledby={questionId}
          className="flex flex-col gap-2 rounded-lg border-2 border-zinc-950 p-3"
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            // One Escape should only close this question. The page menu also
            // listens for Escape, and a shared phone has one keyboard focus.
            event.stopPropagation();
            cancel();
          }}
        >
          <p
            id={questionId}
            ref={questionRef}
            tabIndex={-1}
            className="text-lg font-medium focus:outline focus:outline-[3px] focus:outline-offset-[3px] focus:outline-zinc-950"
          >
            Reassign {sectionName} ({courseTitle}) from {outgoingName}? This prepares a handoff. The teachers you chose stay selected.
          </p>
          <button className={secondaryButtonClass} type="button" disabled={pending} onClick={cancel}>
            Cancel
          </button>
          <button className={buttonClass} type="submit" disabled={pending}>
            {pending ? "Reassigning…" : "Reassign section"}
          </button>
        </div>
      ) : (
        <button ref={openerRef} className={buttonClass} type="button" onClick={() => setConfirming(true)}>
          Reassign section
        </button>
      )}
    </form>
  );
}
