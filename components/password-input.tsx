"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useT } from "@/components/i18n/locale-provider";
import { inputClass } from "./ui";

type PasswordInputProps = Omit<ComponentProps<"input">, "type" | "className">;

/// One eye for every secret field. The browser's own reveal button is hidden
/// in globals.css, so Edge and Chrome show this control only.
export function PasswordInput(props: PasswordInputProps) {
  const t = useT();
  const [shown, setShown] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    function hide() {
      setShown(false);
    }
    form.addEventListener("submit", hide);
    form.addEventListener("reset", hide);
    return () => {
      form.removeEventListener("submit", hide);
      form.removeEventListener("reset", hide);
    };
  }, []);

  return (
    <span className="relative block min-w-0">
      <input {...props} ref={inputRef} type={shown ? "text" : "password"} className={`${inputClass} pr-12`} />
      <button
        type="button"
        aria-label={shown ? t("common.hidePassword") : t("common.showPassword")}
        aria-pressed={shown}
        className="absolute top-1/2 right-1 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-md text-ink focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-ink"
        onMouseDown={(event) => {
          // Keep the caret in the field. A click would move focus onto the eye.
          event.preventDefault();
        }}
        onClick={() => {
          setShown((value) => !value);
          inputRef.current?.focus();
        }}
      >
        {shown ? <EyeOff aria-hidden="true" className="size-5" /> : <Eye aria-hidden="true" className="size-5" />}
      </button>
    </span>
  );
}
