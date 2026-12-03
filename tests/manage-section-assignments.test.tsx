// @vitest-environment happy-dom
// The section menu is one stacked form. Changing the section swaps the
// button, so a phone does not show two separate forms.

import { act } from "react";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ManageSectionAssignments } from "@/components/manage-section-assignments";
import type { ManagedSection } from "@/lib/lms/section-management";

const { reassignSectionAction } = vi.hoisted(() => ({
  reassignSectionAction: vi.fn<(formData: FormData) => Promise<void>>(async () => undefined),
}));

vi.mock("@/app/actions/handoff", () => ({
  assignUnstaffedSectionAction: vi.fn(async () => undefined),
  reassignSectionAction,
}));

const sections: ManagedSection[] = [
  {
    id: "empty",
    courseTitle: "Demo English and Number Sense",
    sectionName: "Afternoon Group",
    centerId: "centre",
    currentTeachers: [],
  },
  {
    id: "one",
    courseTitle: "Demo English and Number Sense",
    sectionName: "Morning Group",
    centerId: "centre",
    currentTeachers: [{ id: "ada", name: "Ada" }],
  },
  {
    id: "two",
    courseTitle: "Demo English and Number Sense",
    sectionName: "Evening Group",
    centerId: "centre",
    currentTeachers: [{ id: "ada", name: "Ada" }, { id: "bo", name: "Bo" }],
  },
];

const teachers = [
  { id: "ada", name: "Ada", centerId: "centre" },
  { id: "bo", name: "Bo", centerId: "centre" },
  { id: "cy", name: "Cy", centerId: "centre" },
];

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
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

async function renderForm() {
  await act(async () => {
    root.render(
      <ManageSectionAssignments
        sections={sections}
        teachers={teachers}
        blankHint="Choose the teacher who is taking over."
        blankOptionLabel="No incoming teacher — send the report to me"
      />,
    );
  });
}

function sectionSelect(): HTMLSelectElement {
  const select = container.querySelector("select");
  if (!(select instanceof HTMLSelectElement)) throw new Error("section select missing");
  return select;
}

async function choose(id: string) {
  const select = sectionSelect();
  await act(async () => {
    select.value = id;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

describe("manage section assignments", () => {
  it("shows staffed and unstaffed sections, then the matching action", async () => {
    await renderForm();
    const text = container.textContent ?? "";
    expect(text).toContain("Manage subject assignments");
    expect(sectionSelect().className).toContain("w-full");
    expect(sectionSelect().className).toContain("min-h-12");
    const options = [...sectionSelect().options].map((option) => option.textContent);
    expect(options).toEqual([
      "Demo English and Number Sense · Afternoon Group — Unstaffed",
      "Demo English and Number Sense · Morning Group — 1 current teacher",
      "Demo English and Number Sense · Evening Group — 2 current teachers",
    ]);

    expect(text).toContain("No current teacher");
    expect([...container.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["Assign teacher"]);
    const assign = container.querySelector("form")?.querySelector("select");
    expect(assign?.className).toContain("w-full");

    await choose("one");
    expect(container.textContent).toContain("This transfers the assignment for Ada.");
    expect([...container.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["Reassign subject"]);
    const hidden = container.querySelector("input[name='assignment']");
    expect(hidden).toHaveProperty("value", "one|ada");

    await choose("two");
    expect(container.textContent).toContain("The handoff covers only the selected assignment.");
    const outgoing = [...container.querySelectorAll("select")].at(1);
    expect(outgoing?.querySelectorAll("option")).toHaveLength(2);
    expect(container.querySelector("input[name='assignment']")).toHaveProperty("value", "two|ada");
  });

  it("asks before reassigning, and Cancel, Escape, and one confirm keep the chosen teachers", async () => {
    await renderForm();
    await choose("one");
    const incoming = container.querySelector("select[name='incomingTeacherId']");
    if (!(incoming instanceof HTMLSelectElement)) throw new Error("incoming teacher missing");
    await act(async () => {
      incoming.value = "cy";
      incoming.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const open = () => {
      const button = [...container.querySelectorAll("button")].find((item) => item.textContent === "Reassign subject");
      if (!(button instanceof HTMLButtonElement)) throw new Error("missing Reassign subject");
      return button;
    };
    expect(open().type).toBe("button");
    await act(async () => {
      open().click();
    });
    expect(reassignSectionAction).not.toHaveBeenCalled();
    const dialog = () => document.querySelector("[role='dialog']");
    const dialogButton = (label: string) => {
      const button = [...(dialog()?.querySelectorAll("button") ?? [])].find((item) => item.textContent === label);
      if (!(button instanceof HTMLButtonElement)) throw new Error(`missing ${label}`);
      return button;
    };
    expect(dialog()?.textContent).toContain("Reassign Morning Group (Demo English and Number Sense) from Ada?");
    expect(dialog()?.textContent).toContain("This prepares a handoff. The teachers you chose stay selected.");
    expect(document.activeElement).toBe(dialogButton("Cancel"));
    expect(incoming.value).toBe("cy");

    await act(async () => {
      dialogButton("Cancel").click();
    });
    expect(reassignSectionAction).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("prepares a handoff");
    expect(document.activeElement).toBe(open());
    expect(container.querySelector("select[name='incomingTeacherId']")).toHaveProperty("value", "cy");

    await act(async () => {
      open().click();
    });
    if (!(dialog() instanceof HTMLElement)) throw new Error("missing confirmation");
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(reassignSectionAction).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(open());
    expect(container.querySelector("select[name='incomingTeacherId']")).toHaveProperty("value", "cy");

    await act(async () => {
      open().click();
    });
    const confirm = dialogButton("Reassign subject");
    await act(async () => {
      confirm.click();
      confirm.click();
    });
    expect(reassignSectionAction).toHaveBeenCalledTimes(1);
    const submitted = reassignSectionAction.mock.calls[0]?.[0];
    if (!(submitted instanceof FormData)) throw new Error("the reassignment was not submitted");
    expect(submitted.get("assignment")).toBe("one|ada");
    expect(submitted.get("incomingTeacherId")).toBe("cy");
  });
});