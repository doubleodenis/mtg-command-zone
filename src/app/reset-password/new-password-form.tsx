"use client";

import * as React from "react";
import { PasswordField } from "@/components/ui/password-field";
import { Button } from "@/components/ui/button";
import { authErrorMessage, passwordProblem } from "@/lib/auth-messages";
import { createClient } from "@/lib/supabase/client";

export function NewPasswordForm({ email }: { email: string }) {
  const [password, setPassword] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(password);
    setError(problem);
    if (problem) return;

    setSaving(true);
    const { error } = await createClient().auth.updateUser({ password });
    if (error) {
      setError(authErrorMessage(error));
      setSaving(false);
      return;
    }
    window.location.assign("/");
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <h1 className="text-center font-display text-2xl font-bold text-text-1">Choose a new password</h1>
      <p className="text-center text-sm text-text-2">For {email}</p>
      <PasswordField value={password} onChange={setPassword} isNew disabled={saving} />
      {error && (
        <p role="alert" className="text-center text-sm text-loss">
          {error}
        </p>
      )}
      <Button type="submit" className="h-11 w-full" disabled={saving || !password}>
        {saving ? "Saving..." : "Save password"}
      </Button>
    </form>
  );
}
