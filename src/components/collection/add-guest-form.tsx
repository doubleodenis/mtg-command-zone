"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addPodGuest } from "@/app/actions/pod-player";

interface AddGuestFormProps {
  collectionId: string;
}

/**
 * Add a guest to the pod by name, without logging a game. They show up in
 * the add-players sheet when logging, and get an invite link here.
 */
export function AddGuestForm({ collectionId }: AddGuestFormProps) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (!open) {
    return (
      <Button type="button" size="sm" variant="secondary" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        Add guest
      </Button>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    const result = await addPodGuest(collectionId, name, null);
    setIsSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    setName("");
    setOpen(false);
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="space-y-1">
      <div className="flex items-center gap-2">
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Guest's name"
          aria-label="Guest's name"
          maxLength={60}
          className="min-w-0 flex-1 rounded-lg border border-card-border bg-bg-raised px-3 py-2 text-sm text-text-1 placeholder:text-text-3 focus:border-accent-ring focus:outline-none"
        />
        <Button type="submit" size="sm" disabled={!name.trim() || isSaving}>
          {isSaving ? "Adding..." : "Add"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-loss">
          {error}
        </p>
      )}
    </form>
  );
}
