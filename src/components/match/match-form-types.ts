import type { Bracket, FriendshipStatus } from "@/types";

export type ParticipantSlot = {
  type: "empty" | "registered" | "placeholder";
  userId?: string;
  username?: string;
  displayName?: string;
  avatarUrl?: string;
  deckId?: string;
  deckName?: string;
  placeholderName?: string;
  commanderName?: string;
  team?: string;
  /** Bracket picked for a seat with no deck; unset means the player's last one in the pod, else 2 */
  bracket?: Bracket;
  isWinner: boolean;
};

/** A pod the user can log a match in. 'personal' stands for their personal pod before it exists. */
export type PodOption = {
  id: string;
  name: string;
  isPersonal: boolean;
  /** The pod owner approves matches the user logs there */
  needsApproval: boolean;
};

export type SearchResult = {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  friendshipStatus?: FriendshipStatus | null;
  isFriend?: boolean;
};

