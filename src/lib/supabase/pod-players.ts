/**
 * Pod player queries
 *
 * A pod player is anyone who plays in a pod: a registered member, or a guest
 * without an account. Guests are claimed with a one-time invite link that a
 * pod member copies from the pod's members page.
 *
 * Pod players are created by the database (see migration 033): members get
 * one when they join, and a guest is found or created by name whenever a
 * match in the pod is logged with that guest. The app never writes
 * pod_players rows directly.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import type { PodPlayer, PodPlayerInvite, Result } from "@/types";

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
    },
  };
}

/**
 * Claim a guest pod player with its invite token. Every match the guest
 * played moves to the caller's account and the caller joins the pod.
 * Returns the pod id.
 */
export async function claimPodPlayer(
  client: SupabaseClient<Database>,
  token: string,
): Promise<Result<string>> {
  const { data, error } = await client.rpc("claim_pod_player", {
    p_token: token,
  });
  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? "Could not claim this player",
    };
  }
  return { success: true, data };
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
};

export async function getPodRecentPlay(
  client: SupabaseClient<Database>,
  collectionId: string,
): Promise<Result<PodRecentPlay>> {
  const { data, error } = await client
    .from("matches")
    .select(
      "format_id, played_at, participants:match_participants!match_participants_match_id_fkey(user_id, deck_id, pod_player_id)",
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
    }>;
  };

  const rows = (data ?? []) as unknown as Row[];
  const recent: PodRecentPlay = {
    lastFormatId: rows[0]?.format_id ?? null,
    lastDeckByUser: {},
    lastPlayedByPodPlayer: {},
  };

  // Newest first, so the first value seen for each key wins.
  for (const row of rows) {
    for (const seat of row.participants ?? []) {
      if (seat.user_id && seat.deck_id && !(seat.user_id in recent.lastDeckByUser)) {
        recent.lastDeckByUser[seat.user_id] = seat.deck_id;
      }
      if (seat.pod_player_id && !(seat.pod_player_id in recent.lastPlayedByPodPlayer)) {
        recent.lastPlayedByPodPlayer[seat.pod_player_id] = row.played_at;
      }
    }
  }

  return { success: true, data: recent };
}
