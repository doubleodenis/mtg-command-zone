"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { createClient } from "@/lib/supabase/client";
import { isUsernameAvailable } from "@/lib/supabase/profiles";
import { formatUsernameInput, USERNAME_MAX, usernameProblem } from "@/lib/profile-rules";

type Check = { username: string; available: boolean | null };

/**
 * A username box that says whether the name is free as you type. `current` is
 * the player's own username, which needs no check.
 */
export function UsernameField({
  value,
  onChange,
  current,
  error,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  current?: string;
  error?: string | null;
  disabled?: boolean;
}) {
  const [check, setCheck] = React.useState<Check | null>(null);
  const problem = value ? usernameProblem(value) : null;
  const needsCheck = value !== "" && value !== current && !problem;

  React.useEffect(() => {
    if (!needsCheck) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const available = await isUsernameAvailable(createClient(), value);
      if (!stale) setCheck({ username: value, available });
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [needsCheck, value]);

  const available = needsCheck && check?.username === value ? check.available : undefined;

  return (
    <Field
      label="Username"
      htmlFor="username"
      error={error ?? (available === false ? `@${value} is taken.` : null)}
      hint={
        available ? (
          <span className="text-win">@{value} is available.</span>
        ) : (
          problem ?? "Lowercase letters, numbers and underscores. It's your profile link."
        )
      }
    >
      <div className="relative">
        <span aria-hidden className="absolute top-1/2 left-4 -translate-y-1/2 text-text-3">
          @
        </span>
        <Input
          id="username"
          value={value}
          onChange={(e) => onChange(formatUsernameInput(e.target.value))}
          maxLength={USERNAME_MAX}
          disabled={disabled}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          required
          className="pl-9"
        />
      </div>
    </Field>
  );
}
