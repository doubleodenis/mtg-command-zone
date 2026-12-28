import Link from "next/link";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { InlineTabNav } from "@/components/layout";
import { getMainNav } from "@/lib/nav-config";
import { NavbarSearch } from "./navbar-search";
import { ProfileDropdown } from "./profile-dropdown";
import { NotificationDropdown } from "./notification-dropdown";
import { FriendDropdown } from "./friend-dropdown";
import {
  getNotifications,
  getUnseenNotificationCount,
  getFriends,
  getIncomingFriendRequests,
  getIncomingFriendRequestCount,
} from "@/lib/supabase";
import type { NotificationWithActor } from "@/types/notification";
import type { Friend, FriendRequest } from "@/types";

type NavbarProfile = {
  username: string;
  display_name: string | null;
  avatar_url: string | null;
};

export async function Navbar() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let profile: NavbarProfile | null = null;
  let notifications: NotificationWithActor[] = [];
  let unseenCount = 0;
  let friends: Friend[] = [];
  let pendingRequests: FriendRequest[] = [];
  let pendingFriendCount = 0;

  if (user) {
    const { data, error } = await supabase
      .from("profiles")
      .select("username, display_name, avatar_url")
      .eq("id", user.id)
      .single();
    
    if (error) {
      // Couldn't load the profile: keep the menu usable without it
      profile = { username: "player", display_name: null, avatar_url: null };
    } else {
      profile = data;
    }

    // Fetch notifications and friends data in parallel
    const [
      notificationsResult,
      unseenResult,
      friendsResult,
      pendingRequestsResult,
      pendingCountResult,
    ] = await Promise.all([
      getNotifications(supabase, user.id, { limit: 10 }),
      getUnseenNotificationCount(supabase, user.id),
      getFriends(supabase, user.id),
      getIncomingFriendRequests(supabase, user.id),
      getIncomingFriendRequestCount(supabase, user.id),
    ]);

    if (notificationsResult.success) {
      notifications = notificationsResult.data;
    }
    if (unseenResult.success) {
      unseenCount = unseenResult.data;
    }
    if (friendsResult.success) {
      friends = friendsResult.data;
    }
    if (pendingRequestsResult.success) {
      pendingRequests = pendingRequestsResult.data;
    }
    if (pendingCountResult.success) {
      pendingFriendCount = pendingCountResult.data;
    }
  }

  return (
    <header className="sticky top-0 z-50 w-full h-topbar bg-bg-surface/90 backdrop-blur-md border-b border-card-border">
      <div className="max-w-6xl md:mx-auto px-4 h-full flex items-center justify-between">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 text-wordmark text-text-1 hover:text-accent transition-colors shrink-0">
          <span className="hidden min-[360px]:inline">Command<span className="text-accent">Zone</span></span>
        </Link>

        {user && profile && (
          <InlineTabNav items={getMainNav(profile.username)} className="ml-8 hidden lg:flex" />
        )}

        <div className="flex-1 max-w-sm mx-8 hidden md:block lg:max-w-xs lg:ml-auto lg:mr-4">
          <NavbarSearch />
        </div>

        {/* Navigation */}
        <nav className="flex items-center gap-1.5 sm:gap-3">
          {user && profile ? (
            <>
              {/* Icon button on mobile, text button on desktop */}
              <Button asChild size="sm" className="hidden sm:inline-flex">
                <Link href="/matches/new">Log game</Link>
              </Button>
              <Button asChild size="sm" className="sm:hidden !px-2">
                <Link href="/matches/new" aria-label="Log game">
                  <PlusIcon className="w-4 h-4" />
                </Link>
              </Button>
              <FriendDropdown
                initialFriends={friends}
                initialPendingRequests={pendingRequests}
                initialPendingCount={pendingFriendCount}
                userId={user.id}
              />
              <NotificationDropdown
                initialNotifications={notifications ?? []}
                initialUnseenCount={unseenCount}
                userId={user.id}
              />
              <ProfileDropdown
                username={profile.username}
                displayName={profile.display_name}
                avatarUrl={profile.avatar_url}
              />
            </>
          ) : (
            <>
              <NavLink href="/login">Log in</NavLink>
              <Button asChild size="sm">
                <Link href="/login?mode=signup">Sign up</Link>
              </Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="text-ui text-text-2 hover:text-text-1 transition-colors px-2 py-1"
    >
      {children}
    </Link>
  );
}

function PlusIcon({ className }: { className?: string }) {
  return <Plus className={className} />;
}
