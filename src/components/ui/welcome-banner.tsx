import type { RoleName } from "@/lib/auth/permissions";
import { roleLabel } from "@/lib/navigation";
import { RoleIllustration } from "./role-illustration";
import { ROLE_TONE, toneClasses, cx } from "./tones";

export function WelcomeBanner({
  role,
  name,
  lede,
  chip,
  chipLabel = "Centre code",
}: {
  role: RoleName;
  name: string;
  lede?: string;
  /// A short code beside the subtitle. A whole card for a code pushed the
  /// real jobs down a shared phone, so the code sits on the greeting instead.
  chip?: string;
  chipLabel?: string;
}) {
  const tone = toneClasses[ROLE_TONE[role]];
  return (
    <section className={cx("flex min-w-0 items-center gap-3 rounded-2xl px-5 py-5", tone.fill)}>
      <div className="min-w-0 flex-1">
        <p className={cx("text-base font-semibold", tone.ink)}>{roleLabel(role)}</p>
        <p className={cx("break-words text-2xl font-semibold leading-tight", tone.ink)}>Hello, {name}</p>
        {lede || chip ? (
          <p className={cx("mt-1 break-words text-lg leading-7", tone.ink)}>
            {lede}
            {chip ? (
              <span
                className="ml-2 inline-flex max-w-full break-all rounded-full bg-chip px-2 py-0.5 align-middle text-sm font-medium text-ink"
                aria-label={`${chipLabel} ${chip}`}
              >
                {chip}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
      <RoleIllustration role={role} />
    </section>
  );
}
