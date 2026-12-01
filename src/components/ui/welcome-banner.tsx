import type { RoleName } from "@/lib/auth/permissions";
import { roleLabel } from "@/lib/navigation";
import { ROLE_TONE, toneClasses, cx } from "./tones";

export function WelcomeBanner({
  role,
  name,
  lede,
}: {
  role: RoleName;
  name: string;
  lede?: string;
}) {
  const tone = toneClasses[ROLE_TONE[role]];
  return (
    <section className={cx("min-w-0 rounded-2xl px-5 py-5", tone.fill)}>
      <p className={cx("text-base font-semibold", tone.ink)}>{roleLabel(role)}</p>
      <p className={cx("break-words text-2xl font-semibold leading-tight", tone.ink)}>Hello, {name}</p>
      {lede ? <p className={cx("mt-1 break-words text-lg leading-7", tone.ink)}>{lede}</p> : null}
    </section>
  );
}
