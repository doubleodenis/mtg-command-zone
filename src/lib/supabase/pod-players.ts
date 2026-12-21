/**
 * Pod player queries
 *
 * A pod player is anyone who plays in a pod: a registered member, or a guest
 * without an account. A guest is claimed with an invite link that a pod
 * member copies from the pod's members page, once the pod owner approves.
 *
 * Pod players are created by the database (see migrations 033 and 038):
 * members get one when they join, a guest is found or created by name
 * whenever a match in the pod is logged with that guest, and a member can
 * add a guest from the members page (add_pod_guest). Opening a guest's invite
 * link asks the pod owner, who approves the claim. The app never writes
 * pod_players rows directly.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import type {
  Bracket,
  PodPlayer,
  PodPlayerClaimRequest,
  PodPlayerClaimStatus,
  PodPlayerInvite,
  PodInvite,
  PodInviteGuest,
  Result,
} from "@/types";

type PodPlayerRow = {
  id: string;
  collection_id: string;
  display_name: string;
  user_id: string | null;
  default_commander_name: string | null;
  claimed_at: string | null;
  profile: {
    id: string;
    username: string;
    display_name: string | null;
    avatar_url: string | null;
  } | null;
};

function mapPodPlayerRow(row: PodPlayerRow): PodPlayer {
  return {
    id: row.id,
    collectionId: row.collection_id,
    displayName: row.display_name,
    userId: row.user_id,
    defaultCommanderName: row.default_commander_name,
    claimedAt: row.claimed_at,
    profile: row.profile
      ? {
          id: row.profile.id,
          username: row.profile.username,
          displayName: row.profile.display_name,
          avatarUrl: row.profile.avatar_url,
        }
      : null,
  };
}

/**
 * Everyone who plays in a pod, registered players first, then guests,
 * each group by name.
 */
export async function getPodPlayers(
  client: SupabaseClient<Database>,
  collectionId: string,
): Promise<Result<PodPlayer[]>> {
  const { data, error } = await client
    .from("pod_players")
    .select(
      "id, collection_id, display_name, user_id, default_commander_name, claimed_at, profile:profiles!pod_players_user_id_fkey(id, username, display_name, avatar_url)",
    )
    .eq("collection_id", collectionId);

  if (error) {
    return { success: false, error: error.message };
  }

  const players = (data as unknown as PodPlayerRow[]).map(mapPodPlayerRow);
  players.sort((a, b) => {
    if ((a.userId === null) !== (b.userId === null)) {
      return a.userId === null ? 1 : -1;
    }
    const nameA =
      a.profile?.displayName || a.profile?.username || a.displayName;
    const nameB =
      b.profile?.displayName || b.profile?.username || b.displayName;
    return nameA.localeCompare(nameB, undefined, { sensitivity: "base" });
  });

  return { success: true, data: players };
}

/**
 * The caller's personal pod id, created on first use.
 */
export async function getOrCreatePersonalPod(
  client: SupabaseClient<Database>,
): Promise<Result<string>> {
  const { data, error } = await client.rpc("get_or_create_personal_pod");
  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? "Could not open your personal pod",
    };
  }
  return { success: true, data };
}

/**
 * The invite token for a guest pod player, created on first use.
 * Only members of the pod can get it.
 */
export async function getOrCreatePodPlayerInvite(
  client: SupabaseClient<Database>,
  podPlayerId: string,
): Promise<Result<string>> {
  const { data, error } = await client.rpc("get_or_create_pod_player_invite", {
    p_pod_player_id: podPlayerId,
  });
  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? "Could not create the invite link",
    };
  }
  return { success: true, data };
}

/**
 * What an invite link is for. Returns null when the token is unknown.
 */
export async function getPodPlayerInvite(
  client: SupabaseClient<Database>,
  token: string,
): Promise<Result<PodPlayerInvite | null>> {
  const { data, error } = await client.rpc("get_pod_player_invite", {
    p_token: token,
  });
  if (error) {
    return { success: false, error: error.message };
  }
  const row = data?.[0];
  if (!row) {
    return { success: true, data: null };
  }
  return {
    success: true,
    data: {
      podPlayerId: row.pod_player_id,
      displayName: row.display_name,
      collectionId: row.collection_id,
      collectionName: row.collection_name,
      matchCount: row.match_count,
      commanderNames: row.commander_names ?? [],
      isClaimed: row.is_claimed,
      alreadyInPod: row.already_in_pod,
      isPodOwner: row.is_pod_owner,
      requestStatus: (row.request_status as PodPlayerClaimStatus | null) ?? null,
    },
  };
}

/**
 * Ask to claim a guest pod player with its invite token. The pod owner
 * approves the request; their own request is applied at once ("claimed").
 */
export async function requestPodPlayerClaim(
  client: SupabaseClient<Database>,
  token: string,
): Promise<Result<{ status: "pending" | "claimed"; collectionId: string }>> {
  const { data, error } = await client.rpc("request_pod_player_claim", {
    p_token: token,
  });
  const row = data?.[0];
  if (error || !row) {
    return {
      success: false,
      error: error?.message ?? "Could not send the request",
    };
  }
  return {
    success: true,
    data: { status: row.status === "claimed" ? "claimed" : "pending", collectionId: row.collection_id },
  };
}

/**
 * The pod owner's answer to a claim request. Approving moves the guest's
 * games onto the requester's account. Returns the pod id.
 */
export async function decidePodPlayerClaim(
  client: SupabaseClient<Database>,
  requestId: string,
  approve: boolean,
): Promise<Result<string>> {
  const { data, error } = await client.rpc("decide_pod_player_claim", {
    p_request_id: requestId,
    p_approve: approve,
  });
  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not answer the request" };
  }
  return { success: true, data };
}

/**
 * Add a guest to a pod by name, with an optional usual commander. Any pod
 * member may. Returns the pod player id.
 */
export async function addPodGuest(
  client: SupabaseClient<Database>,
  collectionId: string,
  name: string,
  commanderName: string | null,
): Promise<Result<string>> {
  const { data, error } = await client.rpc("add_pod_guest", {
    p_collection_id: collectionId,
    p_name: name,
    ...(commanderName ? { p_commander: commanderName } : {}),
  });
  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not add the guest" };
  }
  return { success: true, data };
}

/**
 * Open claim requests in a pod, oldest first. Only the pod owner can see
 * them (RLS).
 */
export async function getPendingClaimRequests(
  client: SupabaseClient<Database>,
  collectionId: string,
): Promise<Result<PodPlayerClaimRequest[]>> {
  const { data, error } = await client
    .from("pod_player_claim_requests")
    .select(
      "id, pod_player_id, created_at, " +
        "pod_player:pod_players!pod_player_claim_requests_pod_player_id_fkey(display_name), " +
        "requester:profiles!pod_player_claim_requests_requester_id_fkey(id, username, display_name, avatar_url)",
    )
    .eq("collection_id", collectionId)
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  if (error) {
    return { success: false, error: error.message };
  }

  type Row = {
    id: string;
    pod_player_id: string;
    created_at: string;
    pod_player: { display_name: string } | null;
    requester: { id: string; username: string; display_name: string | null; avatar_url: string | null } | null;
  };

  return {
    success: true,
    data: (data as unknown as Row[])
      .filter((r) => r.requester)
      .map((r) => ({
        id: r.id,
        podPlayerId: r.pod_player_id,
        guestName: r.pod_player?.display_name ?? "Guest",
        requester: {
          id: r.requester!.id,
          username: r.requester!.username,
          displayName: r.requester!.display_name,
          avatarUrl: r.requester!.avatar_url,
        },
        createdAt: r.created_at,
      })),
  };
}

/**
 * What a pod's recent games say about the next one: the format played last,
 * the deck each registered player used last, and when each pod player last
 * played (for sorting the add-players list by recent opponents).
 */
export type PodRecentPlay = {
  lastFormatId: string | null;
  lastDeckByUser: Record<string, string>;
  lastPlayedByPodPlayer: Record<string, string>;
  /**
   * The bracket each player's seat was logged with last time, by user id for
   * players with an account and by lower-case name for guests. Seeds the
   * bracket of a seat whose deck isn't known.
   */
  lastBracketByUser: Record<string, Bracket>;
  lastBracketByGuest: Record<string, Bracket>;
};

export async function getPodRecentPlay(
  client: SupabaseClient<Database>,
  collectionId: string,
): Promise<Result<PodRecentPlay>> {
  const { data, error } = await client
    .from("matches")
    .select(
      "format_id, played_at, participants:match_participants!match_participants_match_id_fkey(user_id, deck_id, pod_player_id, placeholder_name, bracket)",
    )
    .eq("pod_id", collectionId)
    .order("played_at", { ascending: false })
    .limit(40);

  if (error) {
    return { success: false, error: error.message };
  }

  type Row = {
    format_id: string;
    played_at: string;
    participants: Array<{
      user_id: string | null;
      deck_id: string | null;
      pod_player_id: string | null;
      placeholder_name: string | null;
      bracket: number;
    }>;
  };

  const rows = (data ?? []) as unknown as Row[];
  const recent: PodRecentPlay = {
    lastFormatId: rows[0]?.format_id ?? null,
    lastDeckByUser: {},
    lastPlayedByPodPlayer: {},
    lastBracketByUser: {},
    lastBracketByGuest: {},
  };

  // Newest first, so the first value seen for each key wins.
  for (const row of rows) {
    for (const seat of row.participants ?? []) {
      if (seat.user_id && seat.deck_id && !(seat.user_id in recent.lastDeckByUser)) {
        recent.lastDeckByUser[seat.user_id] = seat.deck_id;
      }
      if (isBracket(seat.bracket)) {
        if (seat.user_id && !(seat.user_id in recent.lastBracketByUser)) {
          recent.lastBracketByUser[seat.user_id] = seat.bracket;
        }
        const guest = seat.placeholder_name?.trim().toLowerCase();
        if (!seat.user_id && guest && !(guest in recent.lastBracketByGuest)) {
          recent.lastBracketByGuest[guest] = seat.bracket;
        }
      }
      if (seat.pod_player_id && !(seat.pod_player_id in recent.lastPlayedByPodPlayer)) {
        recent.lastPlayedByPodPlayer[seat.pod_player_id] = row.played_at;
      }
    }
  }

  return { success: true, data: recent };
}

function isBracket(value: number): value is Bracket {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

// ============================================
// The pod's invite link (migration 040)
// ============================================

/** The pod's invite token, made on first use. Members only. */
export async function getOrCreatePodInvite(
  client: SupabaseClient<Database>,
  collectionId: string,
): Promise<Result<string>> {
  const { data, error } = await client.rpc("get_or_create_pod_invite", {
    p_collection_id: collectionId,
  });
  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not make the invite link" };
  }
  return { success: true, data };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asClaimStatus(value: unknown): PodPlayerClaimStatus | null {
  return value === "pending" || value === "approved" || value === "declined" ? value : null;
}

function mapPodInviteGuest(value: unknown): PodInviteGuest | null {
  const g = asRecord(value);
  if (!g || typeof g.pod_player_id !== "string" || typeof g.display_name !== "string") return null;
  return {
    podPlayerId: g.pod_player_id,
    displayName: g.display_name,
    matchCount: typeof g.match_count === "number" ? g.match_count : 0,
    commanderNames: Array.isArray(g.commander_names)
      ? g.commander_names.filter((n): n is string => typeof n === "string")
      : [],
    requestStatus: asClaimStatus(g.request_status),
  };
}

/** What the pod's invite link shows; null when the link isn't valid. */
export async function getPodInvite(
  client: SupabaseClient<Database>,
  token: string,
): Promise<Result<PodInvite | null>> {
  const { data, error } = await client.rpc("get_pod_invite", { p_token: token });
  if (error) {
    return { success: false, error: error.message };
  }
  const row = asRecord(data);
  if (!row || typeof row.collection_id !== "string" || typeof row.collection_name !== "string") {
    return { success: true, data: null };
  }
  return {
    success: true,
    data: {
      collectionId: row.collection_id,
      collectionName: row.collection_name,
      ownerUsername: typeof row.owner_username === "string" ? row.owner_username : null,
      memberCount: typeof row.member_count === "number" ? row.member_count : 0,
      isMember: row.is_member === true,
      isOwner: row.is_owner === true,
      guests: Array.isArray(row.guests)
        ? row.guests.map(mapPodInviteGuest).filter((g): g is PodInviteGuest => g !== null)
        : [],
    },
  };
}

/** Join the pod from its invite link. Returns the pod id. */
export async function joinPodByInvite(
  client: SupabaseClient<Database>,
  token: string,
): Promise<Result<string>> {
  const { data, error } = await client.rpc("join_pod_by_invite", { p_token: token });
  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not join the pod" };
  }
  return { success: true, data };
}

/**
 * Ask to be one of the pod's guests from the pod's invite link. The pod
 * owner approves; their own claim goes through at once.
 */
export async function requestPodGuestClaim(
  client: SupabaseClient<Database>,
  token: string,
  podPlayerId: string,
): Promise<Result<{ status: "pending" | "claimed"; collectionId: string }>> {
  const { data, error } = await client.rpc("request_pod_guest_claim", {
    p_token: token,
    p_pod_player_id: podPlayerId,
  });
  const row = data?.[0];
  if (error || !row) {
    return { success: false, error: error?.message ?? "Could not send the request" };
  }
  return {
    success: true,
    data: { status: row.status === "claimed" ? "claimed" : "pending", collectionId: row.collection_id },
  };
}
