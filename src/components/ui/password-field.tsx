"use client";

import * as React from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PASSWORD_RULE } from "@/lib/auth-messages";

/** A password box with Show/Hide. `isNew` states the rule and helps password managers. */
export function PasswordField({
  value,
  onChange,
  isNew,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  isNew?: boolean;
  disabled?: boolean;
}) {
  const [visible, setVisible] = React.useState(false);
  return (
    <Field label="Password" htmlFor="password" hint={isNew ? PASSWORD_RULE : undefined}>
      <div className="relative">
        <Input
          id="password"
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          autoComplete={isNew ? "new-password" : "current-password"}
          className="pr-16"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-semibold text-text-2 hover:text-text-1"
          aria-pressed={visible}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </Field>
  );
}
