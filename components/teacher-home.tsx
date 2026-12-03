import type { ReactNode } from "react";

// Each job already has one card in the home grid. A second "Your work" list
// repeated conflicts and handoff, which is a long scroll on a shared phone.
// This block is only the PIN form and the phone card.

export function TeacherHome({ pin, phone }: { pin: ReactNode; phone: ReactNode }) {
  return (
    <>
      {/* The class stays so the home check can find this block. The form draws
          its own card, so this section does not add a second frame. */}
      <section className="contents bg-zinc-50">{pin}</section>
      {phone}
    </>
  );
}
