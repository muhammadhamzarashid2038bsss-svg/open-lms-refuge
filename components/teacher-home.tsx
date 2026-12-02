import Link from "next/link";
import type { ReactNode } from "react";
import { secondaryButtonClass } from "@/components/ui";
import { cardSurface } from "@/src/components/ui/card";
import { cx } from "@/src/components/ui/tones";

// These three jobs stay under More on a phone, so the home shows the same
// links as cards. Attendance, the gradebook, assigned sections, and materials
// stay in the menu. There is no teacher "today" list to put here.

const tasks = [
  {
    title: "Save a grade or note",
    explanation: "A save stays on this phone first. It is sent when you ask.",
    action: "Save a grade or note on this phone",
    href: "/teacher/records",
  },
  {
    title: "Review conflicts",
    explanation:
      "These grades and notes were edited on two phones before either edit was sent. Both copies are kept.",
    action: "Review grade and note conflicts",
    href: "/teacher/conflicts",
  },
  {
    title: "Handoff reports",
    explanation: "A report is prepared when a teacher is switched off or a section assignment ends.",
    action: "Handoff reports",
    href: "/handoff",
  },
] as const;

export function TeacherHome({ pin, phone }: { pin: ReactNode; phone: ReactNode }) {
  return (
    <>
      <section aria-labelledby="work-heading" className="flex flex-col gap-3">
        <h2 id="work-heading" className="text-xl font-semibold">
          Your work
        </h2>
        <ul className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {tasks.map((task) => (
            <li key={task.href} className={cx("flex h-full min-w-0 flex-col gap-2", cardSurface)}>
              <h3 className="min-w-0 break-words text-xl font-semibold">{task.title}</h3>
              <p className="text-lg leading-7">{task.explanation}</p>
              <Link className={cx(secondaryButtonClass, "mt-auto")} href={task.href}>
                {task.action}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {/* The class stays so the home check can find this block. The form draws
          its own card, so this section does not add a second frame. */}
      <section className="contents bg-zinc-50">{pin}</section>
      {phone}
    </>
  );
}
