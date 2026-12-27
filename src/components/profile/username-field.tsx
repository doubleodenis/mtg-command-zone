"use client";

import * as React from "react";
import { Check, Loader2, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { createClient } from "@/lib/supabase/client";
import { isUsernameAvailable } from "@/lib/supabase/profiles";
import { formatUsernameInput, USERNAME_MAX, usernameProblem } from "@/lib/profile-rules";

type Availability = { username: string; available: boolean | null };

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
  const [check, setCheck] = React.useState<Availability | null>(null);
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

  const checking = needsCheck && available === undefined;
  const shownError = error ?? (available === false ? `@${value} is taken.` : null);

  return (
    <Field
      label="Username"
      htmlFor="username"
      error={shownError}
      hint={
        available ? (
          <span role="status" className="text-win">
            @{value} is available.
          </span>
        ) : (
          // One line in every state, so the form below doesn't move
          (problem ?? "Lowercase letters, numbers, underscores.")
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
          aria-invalid={!!shownError}
          aria-describedby="username-message"
          className="px-9"
        />
        <span aria-hidden className="absolute top-1/2 right-3 -translate-y-1/2">
          {checking && <Loader2 className="h-4 w-4 animate-spin text-text-3" />}
          {available && <Check className="h-4 w-4 text-win" />}
          {available === false && <X className="h-4 w-4 text-loss" />}
        </span>
      </div>
    </Field>
  );
}
