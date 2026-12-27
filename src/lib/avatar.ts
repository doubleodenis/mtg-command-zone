import { buildCommanderImageUrl } from "@/lib/scryfall/api";

/**
 * What profiles.avatar_url can hold (is_allowed_avatar in migration 041):
 * - "avatars/<user id>/<file>.jpg", a photo uploaded to the avatars bucket
 * - "commander:<card name>", that card's Scryfall art
 * - the player's Discord or Google photo URL
 */
const COMMANDER_PREFIX = "commander:";

export function commanderAvatar(commanderName: string): string {
  return `${COMMANDER_PREFIX}${commanderName}`;
}

/** The commander behind an avatar, or null for photos. */
export function avatarCommander(avatar: string | null | undefined): string | null {
  return avatar?.startsWith(COMMANDER_PREFIX) ? avatar.slice(COMMANDER_PREFIX.length) : null;
}

/** The image address for a stored avatar. */
export function resolveAvatarSrc(avatar: string | null | undefined): string | null {
  if (!avatar) return null;
  const commander = avatarCommander(avatar);
  if (commander) return buildCommanderImageUrl(commander, "art_crop");
  if (avatar.startsWith("avatars/")) {
    return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${avatar}`;
  }
  return avatar;
}

/** The Discord or Google photo that came with the account, if it has one. */
function providerAvatar(metadata: Record<string, unknown> | undefined): string | null {
  const url = metadata?.avatar_url;
  if (typeof url !== "string") return null;
  return /^https:\/\/(cdn\.discordapp\.com\/(avatars|embed\/avatars|guilds)|lh3\.googleusercontent\.com\/a-?)\//.test(url)
    ? url
    : null;
}

/** The account's Discord or Google photo with the name to show beside it. */
export function accountProvider(user: { user_metadata: Record<string, unknown> }): { name: string; photo: string } | null {
  const photo = providerAvatar(user.user_metadata);
  if (!photo) return null;
  return { name: photo.includes("discordapp") ? "Discord" : "Google", photo };
}
