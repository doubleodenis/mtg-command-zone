import { createClient } from "@/lib/supabase/server";
import { AUTHENTICATED_NAV } from "@/lib/nav-config";
import { TabNav } from "./sidebar";

/**
 * The main tab nav. Signed out there is nothing to switch between, so it
 * doesn't render; signed in it is the same four tabs on every page.
 */
export async function SiteTabNav() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;
  return <TabNav items={AUTHENTICATED_NAV} />;
}
