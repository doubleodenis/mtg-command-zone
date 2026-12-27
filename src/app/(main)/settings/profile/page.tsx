import { createClient } from "@/lib/supabase/server";
import { getActiveDecks } from "@/lib/supabase";
import { getProfileById } from "@/lib/supabase/profiles";
import { PageHeader } from "@/components/layout";
import { Card, CardContent } from "@/components/ui/card";
import { accountProvider } from "@/lib/avatar";
import { ProfileDetailsForm, UsernameForm } from "./profile-forms";

export default async function ProfileSettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [profileResult, decksResult] = await Promise.all([
    getProfileById(supabase, user.id),
    getActiveDecks(supabase, user.id),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Profile" description="How other players see you" />
      {profileResult.success ? (
        <>
          <ProfileDetailsForm
            profile={profileResult.data}
            provider={accountProvider(user)}
            deckCommanders={decksResult.success ? decksResult.data.map((deck) => deck.commanderName) : []}
          />
          <UsernameForm
            username={profileResult.data.username}
            changedAt={profileResult.data.usernameChangedAt}
          />
        </>
      ) : (
        <Card>
          <CardContent className="p-6">
            <p className="text-text-2">Couldn&apos;t load your profile. Refresh to try again.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
