"use client";

import type { RoleName } from "@/lib/auth/permissions";
import { useT } from "@/components/i18n/locale-provider";
import { roleMessageKey } from "@/lib/i18n/nav";
import { RoleIllustration } from "./role-illustration";
import { ROLE_TONE, toneClasses, cx } from "./tones";

export function WelcomeBanner({
  role,
  name,
  lede,
  chip,
  chipLabel,
}: {
  role: RoleName;
  name: string;
  lede?: string;
  /// A short code beside the subtitle. A whole card for a code pushed the
  /// real jobs down a shared phone, so the code sits on the greeting instead.
  chip?: string;
  chipLabel?: string;
}) {
  const t = useT();
  const tone = toneClasses[ROLE_TONE[role]];
  const codeLabel = chipLabel ?? t("common.centreCode");
  return (
    <section
      className={cx(
        // Under 640px the greeting stays near 96px. From 1024px it shares the
        // Work to do height (about 240px) with the words centred, so there is
        // no empty pastel band under a short greeting.
        "flex h-auto min-w-0 w-full items-center gap-3 rounded-2xl p-4 lg:h-full lg:p-5",
        tone.fill,
      )}
    >
      <div className="min-w-0 flex-1">
        <p className={cx("text-xs font-semibold lg:text-base", tone.ink)}>{t(roleMessageKey(role))}</p>
        <p className={cx("break-words text-xl font-semibold leading-tight lg:text-2xl", tone.ink)}>{t("common.hello", { name })}</p>
        {lede || chip ? (
          <p className={cx("mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-5 lg:text-base lg:leading-6", tone.ink)}>
            {lede ? <span className="min-w-0">{lede}</span> : null}
            {chip ? (
              <span
                className="inline-flex max-w-full break-all rounded-full bg-chip px-2 py-0.5 text-sm font-medium text-ink"
                aria-label={`${codeLabel} ${chip}`}
              >
                {chip}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
      {/* Hidden on a phone so the banner stays near 96px. About 72px from 1024px. */}
      <RoleIllustration className="hidden shrink-0 lg:block lg:h-[72px] lg:w-24" role={role} />
    </section>
  );
}
