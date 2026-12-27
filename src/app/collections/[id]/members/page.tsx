import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, Badge } from "@/components/ui";
import {
  AddGuestForm,
  ClaimRequestRow,
  CopyInviteLinkButton,
  RemoveMemberButton,
} from "@/components/collection";
import { createClient } from "@/lib/supabase/server";
import { getCollectionWithMembers } from "@/lib/supabase";
import {
  getPendingClaimRequests,
  getPodPlayers,
} from "@/lib/supabase/pod-players";

// Force dynamic rendering
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function CollectionMembersPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Fetch collection with members
  const collectionResult = await getCollectionWithMembers(supabase, id);

  // Layout handles 404 for missing/private collections
  if (!collectionResult.success) {
    return null;
  }

  const collection = collectionResult.data;

  // Check if current user is the owner (for remove button)
  const isOwner = collection.members.some(
    (m) => m.userId === user?.id && m.role === "owner",
  );
  // Any member can share a guest's invite link
  const isMember = collection.members.some((m) => m.userId === user?.id);

  // Guests: pod players without an account yet
  const podPlayersResult = await getPodPlayers(supabase, id);
  const guests = podPlayersResult.success
    ? podPlayersResult.data.filter((p) => !p.userId && !p.claimedAt)
    : [];

  // Requests to be a guest, from invite links: the owner approves each one
  const claimRequestsResult = isOwner
    ? await getPendingClaimRequests(supabase, id)
    : null;
  const claimRequests = claimRequestsResult?.success
    ? claimRequestsResult.data
    : [];

  return (
    <div className="space-y-6">
      {claimRequests.length > 0 && (
        <section aria-labelledby="claim-requests-heading" className="space-y-2">
          <h2
            id="claim-requests-heading"
            className="text-text-2 text-sm font-medium"
          >
            Guest requests
          </h2>
          <Card className="border-gold-ring">
            <CardContent className="divide-card-border divide-y p-0">
              {claimRequests.map((request) => (
                <ClaimRequestRow key={request.id} request={request} />
              ))}
            </CardContent>
          </Card>
        </section>
      )}

      <Card>
        <CardContent className="divide-card-border divide-y p-0">
          {collection.members.map((member) => (
            <div key={member.id} className="flex items-center gap-4 px-4 py-3">
              <Link href={`/player/${member.profile.username}`}>
                <Avatar
                  src={member.profile.avatarUrl}
                  fallback={member.profile.displayName || member.profile.username}
                  size="md"
                />
              </Link>

              <div className="min-w-0 flex-1">
                <Link
                  href={`/player/${member.profile.username}`}
                  className="hover:text-accent transition-colors"
                >
                  <p className="text-text-1 truncate font-medium">
                    {member.profile.displayName || member.profile.username}
                  </p>
                </Link>
                <p className="text-text-3 text-sm">
                  Joined {new Date(member.joinedAt).toLocaleDateString()}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Badge variant={member.role === "owner" ? "gold" : "outline"}>
                  {member.role === "owner" ? "Owner" : "Member"}
                </Badge>

                {isOwner && member.role !== "owner" && (
                  <RemoveMemberButton
                    collectionId={id}
                    userId={member.userId}
                    username={member.profile.displayName || member.profile.username}
                  />
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {(guests.length > 0 || isMember) && (
        <section aria-labelledby="pod-guests-heading" className="space-y-2">
          <div className="flex items-center justify-between gap-4">
            <h2
              id="pod-guests-heading"
              className="text-text-2 text-sm font-medium"
            >
              Guests
            </h2>
          </div>
          {isMember && <AddGuestForm collectionId={id} />}
          {isMember && guests.length > 0 && (
            <p className="text-text-3 text-sm">
              Send a guest their invite link. When they open it signed in, the
              pod owner approves them before their games move to their account.
            </p>
          )}
          {guests.length > 0 && (
            <Card>
              <CardContent className="divide-card-border divide-y p-0">
                {guests.map((guest) => (
                  <div
                    key={guest.id}
                    data-testid="pod-guest"
                    className="flex items-center gap-4 px-4 py-3"
                  >
                    <Avatar fallback={guest.displayName} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-text-1 truncate font-medium">
                        {guest.displayName}
                      </p>
                      <p className="text-text-3 truncate text-sm">
                        {guest.defaultCommanderName ?? "Guest"}
                      </p>
                    </div>
                    {isMember && (
                      <CopyInviteLinkButton
                        podPlayerId={guest.id}
                        guestName={guest.displayName}
                      />
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </section>
      )}
    </div>
  );
}
