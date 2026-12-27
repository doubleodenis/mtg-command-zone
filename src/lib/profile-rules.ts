/**
 * Rules for display names and usernames. The database enforces the same ones
 * (check_profile_change in migration 041); these give quick, readable errors.
 */

export const DISPLAY_NAME_MAX = 30;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const USERNAME_CHANGE_DAYS = 30;

const DAY_MS = 86_400_000;

/** Trims, and turns line breaks and runs of spaces into single spaces. */
export function cleanDisplayName(value: string): string {
  return value.replace(/[\s\p{Cc}]+/gu, " ").trim();
}

export function displayNameProblem(value: string): string | null {
  const name = cleanDisplayName(value);
  // Letters, numbers, symbols or emoji: something people can see
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(name)) return "Enter a display name.";
  if ([...name].length > DISPLAY_NAME_MAX) return `Keep it to ${DISPLAY_NAME_MAX} characters or fewer.`;
  return null;
}

/** What typing in the username box produces: lowercase, spaces as underscores. */
export function formatUsernameInput(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s.-]/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, USERNAME_MAX);
}

export function usernameProblem(value: string): string | null {
  if (value.length < USERNAME_MIN) return `Use at least ${USERNAME_MIN} characters.`;
  if (value.length > USERNAME_MAX) return `Keep it to ${USERNAME_MAX} characters or fewer.`;
  if (!/^[a-z0-9_]+$/.test(value)) return "Use lowercase letters, numbers and underscores.";
  return null;
}

/** A username to start from, or "" when the name has nothing to build on. */
export function suggestUsername(name: string): string {
  const base = formatUsernameInput(name.normalize("NFKD").replace(/\p{M}/gu, "").trim())
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  return base.length >= USERNAME_MIN ? base : "";
}

/** When the username can change again, or null when it can change now. */
export function nextUsernameChange(changedAt: string | null, now = new Date()): Date | null {
  if (!changedAt) return null;
  const next = new Date(new Date(changedAt).getTime() + USERNAME_CHANGE_DAYS * DAY_MS);
  return next > now ? next : null;
}

/** Turns a refused profile write into something the player can act on. */
export function profileErrorMessage(error: { code?: string; message: string }): string {
  if (error.message.includes("username_cooldown")) {
    return `You can change your username once every ${USERNAME_CHANGE_DAYS} days.`;
  }
  if (error.message.includes("username_invalid")) return "That username isn't available.";
  if (error.message.includes("display_name_invalid")) {
    return `Enter a display name of up to ${DISPLAY_NAME_MAX} characters.`;
  }
  if (error.message.includes("profiles_avatar_allowed")) return "That picture can't be used. Pick another one.";
  if (error.code === "23505") return "That username is taken.";
  return "Couldn't save your profile. Try again.";
}
