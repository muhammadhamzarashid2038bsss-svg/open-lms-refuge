// @vitest-environment happy-dom

import { act } from "react";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountList } from "@/components/account-list";
import type { AccountView } from "@/lib/data/records";

const { setActiveAction } = vi.hoisted(() => ({
  setActiveAction: vi.fn(async () => undefined),
}));

vi.mock("@/app/actions/accounts", () => ({
  setActiveAction,
}));

const teacher: AccountView = {
  id: "teacher-ada",
  role: "TEACHER",
  email: "ada@demo.invalid",
  displayName: "Ada",
  learnerCode: null,
  active: true,
  centerId: "centre",
};

const learner: AccountView = {
  id: "learner-bo",
  role: "STUDENT",
  email: null,
  displayName: "Bo",
  learnerCode: "LNR-0002",
  active: false,
  centerId: "centre",
};

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  setActiveAction.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

async function renderList() {
  await act(async () => {
    root.render(
      <AccountList
        accounts={[teacher, learner]}
        incomingTeachers={[{ id: "teacher-cy", name: "Cy", centerId: "centre" }]}
        blankIncomingLabel="No incoming teacher — send the reports to me"
        fallbackText="If you do not choose anyone, you receive the reports."
        emptyTeacherText="No other active teacher is at this centre yet."
      />,
    );
  });
}

function buttonNamed(label: string): HTMLButtonElement {
  const button = [...container.querySelectorAll("button")].find((item) => item.textContent === label);
  if (!(button instanceof HTMLButtonElement)) throw new Error(`missing ${label}`);
  return button;
}

describe("account list confirmation", () => {
  it("asks before switching an account off and leaves Switch on as one tap", async () => {
    await renderList();
    const takeover = container.querySelector("select[name='incomingTeacherId']");
    if (!(takeover instanceof HTMLSelectElement)) throw new Error("takeover choice missing");
    await act(async () => {
      takeover.value = "teacher-cy";
      takeover.dispatchEvent(new Event("change", { bubbles: true }));
    });

    expect(buttonNamed("Switch off").type).toBe("button");
    expect(buttonNamed("Switch on").type).toBe("submit");

    await act(async () => {
      buttonNamed("Switch off").click();
    });
    expect(setActiveAction).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Switch off Ada?");
    const group = container.querySelector("[role='group']");
    const question = group?.querySelector("p");
    if (!(group instanceof HTMLElement) || !(question instanceof HTMLParagraphElement)) throw new Error("missing confirmation");
    expect(group.getAttribute("aria-labelledby")).toBe(question.id);
    expect(question.hasAttribute("tabindex")).toBe(false);
    expect(question.className).not.toContain("border");
    expect(question.className).not.toContain("outline");
    expect(document.activeElement).toBe(buttonNamed("Cancel"));
    expect(buttonNamed("Cancel").className).toContain("focus:outline");
    expect(takeover.value).toBe("teacher-cy");

    await act(async () => {
      buttonNamed("Cancel").click();
    });
    expect(setActiveAction).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain("Switch off Ada?");
    expect(document.activeElement).toBe(buttonNamed("Switch off"));
    expect(container.querySelector("select[name='incomingTeacherId']")).toHaveProperty("value", "teacher-cy");

    await act(async () => {
      buttonNamed("Switch off").click();
    });
    const openGroup = container.querySelector("[role='group']");
    if (!(openGroup instanceof HTMLElement)) throw new Error("missing confirmation");
    await act(async () => {
      openGroup.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(setActiveAction).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(buttonNamed("Switch off"));
    expect(container.querySelector("select[name='incomingTeacherId']")).toHaveProperty("value", "teacher-cy");

    await act(async () => {
      buttonNamed("Switch off").click();
    });
    const confirm = container.querySelector("[role='group'] button[type='submit']");
    if (!(confirm instanceof HTMLButtonElement)) throw new Error("missing confirm");
    await act(async () => {
      confirm.click();
      confirm.click();
    });
    expect(setActiveAction).toHaveBeenCalledTimes(1);

    await act(async () => {
      buttonNamed("Switch on").click();
    });
    expect(container.textContent).not.toContain("Switch off Bo?");
    expect(setActiveAction).toHaveBeenCalledTimes(2);
  });
});
