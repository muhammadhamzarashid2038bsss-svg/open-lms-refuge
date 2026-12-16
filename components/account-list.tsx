"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { setActiveAction } from "@/app/actions/accounts";
import type { AccountView } from "@/lib/data/records";
import { ConfirmDialog } from "@/src/components/ui/confirm-dialog";
import { labelClass, secondaryButtonClass } from "./ui";

export function AccountList({
  accounts,
  incomingTeachers,
  blankIncomingLabel,
  fallbackText,
  emptyTeacherText,
}: {
  accounts: AccountView[];
  incomingTeachers: { id: string; name: string; centerId: string }[];
  blankIncomingLabel: string;
  fallbackText: string;
  emptyTeacherText: string;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">Accounts</h2>
      <p className="text-lg leading-7">
        Switching an account off keeps their records. They cannot sign in, and an open session is closed.
      </p>
      <p className="text-lg leading-7">
        When you switch a teacher off, choose the teacher who is taking over their classes. That person receives one
        handoff report for each class and is added to those classes so they can open it. Their old class assignments
        are closed and are not opened again if the account is switched back on. A teacher who was switched
        off from a class today cannot be given that same class again until the next UTC day. {fallbackText} To give different
        subjects to different teachers, use Manage subject assignments first.
      </p>
      <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {accounts.map((account) => {
          const takingOver =
            account.role === "TEACHER" && account.active
              ? incomingTeachers.filter((teacher) => teacher.centerId === account.centerId && teacher.id !== account.id)
              : [];
          return (
            <li key={account.id} className="min-w-0 rounded-xl border border-ink/15 p-3">
              <p className="break-words text-lg font-medium">{account.displayName}</p>
              <p className="break-all text-base">
                {account.role === "PARENT" ? "Parent" : account.role}
                {account.email ? ` · ${account.email}` : ""}
                {account.learnerCode ? ` · ${account.learnerCode}` : ""}
                {account.active ? " · on" : " · off"}
              </p>
              <AccountSwitchForm
                account={account}
                takingOver={takingOver}
                blankIncomingLabel={blankIncomingLabel}
                emptyTeacherText={emptyTeacherText}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function AccountSwitchForm({
  account,
  takingOver,
  blankIncomingLabel,
  emptyTeacherText,
}: {
  account: AccountView;
  takingOver: { id: string; name: string }[];
  blankIncomingLabel: string;
  emptyTeacherText: string;
}) {
  const switchingOff = account.active;
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusToOpener = useRef(false);
  // A second tap can arrive before the button is disabled. This blocks that
  // extra submit without changing who may switch an account off.
  const submitLock = useRef(false);

  useEffect(() => {
    if (confirming || !returnFocusToOpener.current) return;
    returnFocusToOpener.current = false;
    const opener = openerRef.current;
    if (!opener?.isConnected) return;
    opener.focus();
  }, [confirming]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (!switchingOff) return;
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
    <>
    <form id={`account-active-${account.id}`} action={setActiveAction} className="mt-3 flex flex-col gap-3" onSubmit={onSubmit}>
      <input type="hidden" name="userId" value={account.id} />
      <input type="hidden" name="active" value={account.active ? "false" : "true"} />
      {account.role === "TEACHER" && account.active ? (
        <label className={labelClass}>
          Who is taking over?
          <select
            className="min-h-12 w-full rounded-lg border-2 border-zinc-950 bg-card px-3 text-lg"
            name="incomingTeacherId"
            defaultValue=""
          >
            <option value="">{blankIncomingLabel}</option>
            {takingOver.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {account.role === "TEACHER" && account.active && takingOver.length === 0 ? (
        <p className="text-base leading-6">{emptyTeacherText}</p>
      ) : null}
      <button
        ref={switchingOff ? openerRef : undefined}
        className={secondaryButtonClass}
        type={switchingOff ? "button" : "submit"}
        onClick={switchingOff ? () => setConfirming(true) : undefined}
      >
        {account.active ? "Switch off" : "Switch on"}
      </button>
    </form>
    {switchingOff ? (
      <ConfirmDialog
        open={confirming}
        title={`Switch off ${account.displayName}?`}
        confirmLabel={pending ? "Switching off…" : "Switch off"}
        danger
        pending={pending}
        form={`account-active-${account.id}`}
        onCancel={cancel}
        onConfirm={() => undefined}
      >
        They cannot sign in, and an open session is closed. Their records stay.
        {account.role === "TEACHER"
          ? " That person receives one handoff report for each class and is added to those classes so they can open it. Their old class assignments are closed and are not opened again if the account is switched back on."
          : null}
      </ConfirmDialog>
    ) : null}
    </>
  );
}
