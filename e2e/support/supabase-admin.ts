import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/types/database.types";

/**
 * Test data helpers for the end-to-end suite.
 *
 * These talk to the LOCAL Supabase stack (`npx supabase start`) with its
 * service-role key so each test can create its own users, decks and
 * friendships. They refuse to run against anything that isn't localhost, so a
 * misconfigured environment can never write test data into production.
 */

const SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE_KEY = process.env.E2E_SUPABASE_SERVICE_KEY ?? "";

export const TEST_PASSWORD = "E2eTest-Passw0rd";

function assertLocal(url: string) {
  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(
      `E2E tests only run against a local Supabase stack, got ${host}. ` +
        "Set E2E_SUPABASE_URL to http://127.0.0.1:54321."
    );
  }
}

let adminClient: SupabaseClient<Database> | null = null;

export function admin(): SupabaseClient<Database> {
  if (adminClient) return adminClient;
  assertLocal(SUPABASE_URL);
  if (!SERVICE_KEY) {
    throw new Error(
      "E2E_SUPABASE_SERVICE_KEY is not set. Use the local service role key " +
        "from `npx supabase status -o env` (SERVICE_ROLE_KEY)."
    );
  }
  adminClient = createClient<Database>(SUPABASE_URL, SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return adminClient;
}

export type TestUser = {
  id: string;
  email: string;
  password: string;
  username: string;
};

/** Short unique suffix so parallel or repeated runs never collide. */
export function uniqueSuffix(): string {
  return randomUUID().replace(/-/g, "").slice(0, 8);
}

/**
 * Creates a confirmed email/password user with a finished profile; the DB
 * trigger creates the profile. `setUp: false` leaves it for /welcome.
 */
export async function createUser(label: string, options: { setUp?: boolean } = {}): Promise<TestUser> {
  // Usernames stop at 20 characters
  const username = `e2e_${label.slice(0, 7)}_${uniqueSuffix()}`;
  const email = `${username}@example.test`;
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
    user_metadata: { username },
  });
  if (error || !data.user) {
    throw new Error(`createUser(${label}) failed: ${error?.message}`);
  }
  const user = { id: data.user.id, email, password: TEST_PASSWORD, username };
  if (options.setUp === false) return user;
  const { error: profileError } = await admin()
    .from("profiles")
    .update({ display_name: username, onboarded_at: new Date().toISOString() })
    .eq("id", data.user.id);
  if (profileError) {
    throw new Error(`createUser(${label}) profile failed: ${profileError.message}`);
  }
  return user;
}

/** Real color identities for the commanders the tests use. */
const COMMANDER_COLORS: Record<string, string[]> = {
  "Atraxa, Praetors' Voice": ["W", "U", "B", "G"],
  "Krenko, Mob Boss": ["R"],
  "Edgar Markov": ["W", "B", "R"],
};

export async function createDeck(
  ownerId: string,
  commanderName: string,
  deckName: string,
  bracket: 1 | 2 | 3 | 4 | 5 = 2
): Promise<string> {
  const { data, error } = await admin()
    .from("decks")
    .insert({
      owner_id: ownerId,
      commander_name: commanderName,
      deck_name: deckName,
      color_identity: COMMANDER_COLORS[commanderName] ?? ["R"],
      bracket,
    })
    .select("id")
    .single();
  if (error || !data) {
    throw new Error(`createDeck(${commanderName}) failed: ${error?.message}`);
  }
  return data.id;
}

/** Creates a pod owned by `owner` with `members` already in it; returns its id. */
export async function createPod(
  owner: TestUser,
  members: TestUser[],
  name?: string,
  options: { requireConfirmation?: boolean } = {},
): Promise<{ id: string; name: string }> {
  const podName = name ?? `E2E pod ${uniqueSuffix()}`;
  const { data, error } = await admin()
    .from("collections")
    .insert({
      owner_id: owner.id,
      name: podName,
      is_public: false,
      require_confirmation: options.requireConfirmation ?? false,
    })
    .select("id")
    .single();
  if (error || !data) {
    throw new Error(`createPod failed: ${error?.message}`);
  }
  const { error: membersError } = await admin()
    .from("collection_members")
    .insert([
      { collection_id: data.id, user_id: owner.id, role: "owner" as const },
      ...members.map((m) => ({ collection_id: data.id, user_id: m.id, role: "member" as const })),
    ]);
  if (membersError) {
    throw new Error(`createPod members failed: ${membersError.message}`);
  }
  return { id: data.id, name: podName };
}

/** Makes two users friends directly, skipping the request flow. */
export async function makeFriends(a: TestUser, b: TestUser): Promise<void> {
  const { error } = await admin()
    .from("friends")
    .insert({ requester_id: a.id, addressee_id: b.id, status: "accepted" });
  if (error) {
    throw new Error(`makeFriends failed: ${error.message}`);
  }
}

/**
 * A client signed in as `user` with the public anon key, the same access the
 * browser has. Used to check that the database itself refuses a write.
 */
export async function clientAs(user: TestUser): Promise<SupabaseClient<Database>> {
  assertLocal(SUPABASE_URL);
  const anonKey = process.env.E2E_SUPABASE_ANON_KEY;
  if (!anonKey) {
    throw new Error("E2E_SUPABASE_ANON_KEY is not set (ANON_KEY from `npx supabase status -o env`).");
  }
  const client = createClient<Database>(SUPABASE_URL, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error } = await client.auth.signInWithPassword({ email: user.email, password: user.password });
  if (error) throw new Error(`clientAs(${user.username}) failed: ${error.message}`);
  return client;
}

/** The pod's invite link token (migration 040), made directly. */
export async function createPodInvite(podId: string, createdBy: string): Promise<string> {
  const { data, error } = await admin()
    .from("pod_invites")
    .upsert({ collection_id: podId, created_by: createdBy }, { onConflict: "collection_id" })
    .select("token")
    .single();
  if (error || !data) {
    throw new Error(`createPodInvite failed: ${error?.message}`);
  }
  return data.token;
}
