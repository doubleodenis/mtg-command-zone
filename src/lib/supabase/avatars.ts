import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import type { Result } from "@/types";

const BUCKET = "avatars";

/** Deletes a player's uploaded avatars except the ones in `keep`. */
export async function removeUnusedAvatars(
  client: SupabaseClient<Database>,
  userId: string,
  keep: Array<string | null>,
): Promise<void> {
  const { data: files } = await client.storage.from(BUCKET).list(userId);
  const unused = (files ?? [])
    .map((file) => `${userId}/${file.name}`)
    .filter((path) => !keep.includes(`${BUCKET}/${path}`));
  if (unused.length > 0) await client.storage.from(BUCKET).remove(unused);
}

/** Uploads a prepared JPEG and returns the value to store on the profile. */
export async function uploadAvatar(
  client: SupabaseClient<Database>,
  userId: string,
  image: Blob,
): Promise<Result<string>> {
  const path = `${userId}/${crypto.randomUUID()}.jpg`;
  const { error } = await client.storage
    .from(BUCKET)
    .upload(path, image, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) return { success: false, error: error.message };
  return { success: true, data: `${BUCKET}/${path}` };
}
