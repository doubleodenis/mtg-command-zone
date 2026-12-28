import { createClient } from "@/lib/supabase/server";
import { getMainNav } from "@/lib/nav-config";
import { TabNav } from "./sidebar";

/**
 * The main tab nav. Signed out there is nothing to switch between, so it
 * doesn't render; signed in it is the same tabs on every page.
 */
export async function SiteTabNav() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("username").eq("id", user.id).single();
  // On desktop these tabs are in the top bar
  return <TabNav items={getMainNav(profile?.username ?? "")} className="lg:hidden" />;
}
