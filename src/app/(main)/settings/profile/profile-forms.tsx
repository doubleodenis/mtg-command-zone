"use client";

import * as React from "react";
import { changeUsername, updateProfileDetails } from "@/app/actions/profile";
import { AvatarPicker, type AvatarPickerProps } from "@/components/profile/avatar-picker";
import { PlayerPlate } from "@/components/profile/player-plate";
import { UsernameField } from "@/components/profile/username-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  DISPLAY_NAME_MAX,
  displayNameProblem,
  nextUsernameChange,
  USERNAME_CHANGE_DAYS,
} from "@/lib/profile-rules";
import type { Profile } from "@/types";

/** Avatar and display name. Both can change whenever. */
export function ProfileDetailsForm({
  profile,
  provider,
  deckCommanders,
}: {
  profile: Profile;
  provider: AvatarPickerProps["provider"];
  deckCommanders: string[];
}) {
  // Kept here after a save rather than waiting on the page to refresh
  const [saved, setSaved] = React.useState({
    displayName: profile.displayName ?? "",
    avatar: profile.avatarUrl,
  });
  const [displayName, setDisplayName] = React.useState(saved.displayName);
  const [avatar, setAvatar] = React.useState(saved.avatar);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [justSaved, setJustSaved] = React.useState(false);

  const changed = displayName !== saved.displayName || avatar !== saved.avatar;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await updateProfileDetails({ displayName, avatar });
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    const next = { displayName: result.data.displayName ?? "", avatar: result.data.avatarUrl };
    setSaved(next);
    setDisplayName(next.displayName);
    setAvatar(next.avatar);
    setJustSaved(true);
  };

  return (
    <Card>
      <CardContent className="p-6">
        <form onSubmit={submit} className="max-w-md space-y-5">
          <PlayerPlate name={displayName || profile.username} avatar={avatar} />
          <Field label="Display name" htmlFor="display-name" hint="Shown on leaderboards and in games.">
            <Input
              id="display-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={DISPLAY_NAME_MAX}
              autoComplete="nickname"
              aria-describedby="display-name-message"
              disabled={saving}
              required
            />
          </Field>
          <AvatarPicker
            userId={profile.id}
            value={avatar}
            onChange={setAvatar}
            saved={saved.avatar}
            provider={provider}
            deckCommanders={deckCommanders}
            disabled={saving}
          />
          {error && (
            <p role="alert" className="text-sm text-loss">
              {error}
            </p>
          )}
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={!changed || saving || !!displayNameProblem(displayName)}>
              {saving ? "Saving..." : "Save"}
            </Button>
            {changed && !saving && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDisplayName(saved.displayName);
                  setAvatar(saved.avatar);
                  setError(null);
                }}
              >
                Cancel
              </Button>
            )}
            {justSaved && !changed && (
              <p role="status" className="text-sm text-win">
                Saved
              </p>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/** The username, apart from the rest because it moves the profile link. */
export function UsernameForm({ username, changedAt }: { username: string; changedAt: string | null }) {
  const [saved, setSaved] = React.useState({ username, changedAt });
  const [value, setValue] = React.useState(username);
  const [editing, setEditing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const waitUntil = nextUsernameChange(saved.changedAt);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await changeUsername(value);
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    setSaved({ username: result.data.username, changedAt: result.data.usernameChangedAt });
    setEditing(false);
  };

  return (
    <Card>
      <CardContent className="p-6">
        {editing ? (
          <form onSubmit={submit} className="max-w-md space-y-4">
            <UsernameField
              value={value}
              onChange={(next) => {
                setValue(next);
                setError(null);
              }}
              current={saved.username}
              error={error}
              disabled={saving}
            />
            <p className="text-sm text-text-2">
              You can change it once every {USERNAME_CHANGE_DAYS} days. Links to @{saved.username} will lead to
              your new profile.
            </p>
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={saving || value === saved.username}>
                {saving ? "Changing..." : "Change username"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={saving}
                onClick={() => {
                  setValue(saved.username);
                  setError(null);
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-text-1">Username</h2>
              <p className="truncate text-text-2">@{saved.username}</p>
              {waitUntil && (
                <p className="mt-1 text-sm text-text-3">
                  You can change it again on{" "}
                  {waitUntil.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.
                </p>
              )}
            </div>
            <Button type="button" variant="secondary" size="sm" disabled={!!waitUntil} onClick={() => setEditing(true)}>
              Change
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
