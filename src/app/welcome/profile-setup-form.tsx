"use client";

import * as React from "react";
import { completeProfileSetup } from "@/app/actions/profile";
import { AvatarPicker, type AvatarPickerProps } from "@/components/profile/avatar-picker";
import { PlayerPlate } from "@/components/profile/player-plate";
import { UsernameField } from "@/components/profile/username-field";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DISPLAY_NAME_MAX, displayNameProblem, suggestUsername, usernameProblem } from "@/lib/profile-rules";

export function ProfileSetupForm({
  userId,
  initialDisplayName,
  initialUsername,
  initialAvatar,
  provider,
  next,
}: {
  userId: string;
  initialDisplayName: string;
  initialUsername: string;
  initialAvatar: string | null;
  provider: AvatarPickerProps["provider"];
  next: string;
}) {
  const [displayName, setDisplayName] = React.useState(initialDisplayName);
  const [username, setUsername] = React.useState(initialUsername);
  // The username follows the display name until it's typed in directly
  const [usernameEdited, setUsernameEdited] = React.useState(false);
  const [avatar, setAvatar] = React.useState(initialAvatar);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // Shown once they try to continue, not while they are still typing
  const [nameError, setNameError] = React.useState<string | null>(null);
  const [usernameError, setUsernameError] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameProblem = displayNameProblem(displayName);
    const handleProblem = username ? usernameProblem(username) : "Pick a username.";
    setNameError(nameProblem);
    setUsernameError(handleProblem);
    if (nameProblem || handleProblem) {
      document.getElementById(nameProblem ? "display-name" : "username")?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    const result = await completeProfileSetup({ displayName, username, avatar });
    if (!result.success) {
      setError(result.error);
      setSaving(false);
      return;
    }
    // A full load, so no page fetched before setup is shown again
    window.location.assign(next);
  };

  return (
    <form onSubmit={submit} noValidate>
      <h1 className="px-6 pt-6 pb-5 text-center font-display text-2xl font-bold text-text-1">Set up your profile</h1>
      <PlayerPlate
        name={displayName}
        username={username}
        avatar={avatar}
        className="border-y border-card-border bg-bg-surface px-6 py-4"
      />
      <div className="flex flex-col gap-5 p-6">
        <Field label="Display name" htmlFor="display-name" hint="Shown on leaderboards and in games." error={nameError}>
          <Input
            id="display-name"
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              setNameError(null);
              if (!usernameEdited) {
                setUsername(suggestUsername(e.target.value));
                setUsernameError(null);
              }
            }}
            maxLength={DISPLAY_NAME_MAX}
            placeholder="What your pod calls you"
            autoComplete="nickname"
            aria-invalid={!!nameError}
            aria-describedby="display-name-message"
            disabled={saving}
            required
          />
        </Field>
        <UsernameField
          value={username}
          onChange={(value) => {
            setUsername(value);
            setUsernameEdited(true);
            setUsernameError(null);
          }}
          error={usernameError}
          disabled={saving}
        />
        <AvatarPicker
          userId={userId}
          value={avatar}
          onChange={setAvatar}
          saved={initialAvatar}
          provider={provider}
          disabled={saving}
        />
        {error && (
          <p role="alert" className="rounded-lg border border-loss/40 bg-loss/10 p-3 text-center text-sm text-loss">
            {error}
          </p>
        )}
        <Button type="submit" className="h-11 w-full" disabled={saving}>
          {saving ? "Saving..." : "Continue"}
        </Button>
      </div>
    </form>
  );
}
