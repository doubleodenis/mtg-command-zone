import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeRedirectPath } from "@/lib/safe-redirect";

/** Remembers which account finished /welcome, so pages don't look it up each time. */
const SETUP_COOKIE = "cz_setup_done";

/** Pages someone can open before their profile is set up. */
const SETUP_EXEMPT = ["/welcome", "/auth", "/reset-password", "/privacy-policy", "/monitoring"];

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh session if expired - IMPORTANT: do not remove this call
  // It refreshes the auth token and keeps the user logged in
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Protected routes - require authentication
  // Public routes: /, /player/*, /match/*, /collections/[id] (if public)
  const protectedPaths = [
    "/matches",           // Personal match history
    "/decks",             // Deck manager
    "/collections/new",   // Create collection (but not /collections/[id] which may be public)
    "/friends",           // Friends list
    "/notifications",     // Notifications
    "/settings",          // User settings
  ];
  
  // Check if path starts with any protected path
  // Special handling: /collections is protected but /collections/[id] needs page-level auth check
  const isProtectedPath = protectedPaths.some((path) => {
    if (path === "/collections/new") {
      return request.nextUrl.pathname === "/collections/new";
    }
    return request.nextUrl.pathname.startsWith(path);
  }) || (
    // /collections exactly (list view) requires auth, but not /collections/[id]
    request.nextUrl.pathname === "/collections"
  );

  if (isProtectedPath && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("redirectTo", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  // Redirect authenticated users away from auth pages
  const authPaths = ["/login", "/signup"];
  const isAuthPath = authPaths.some((path) =>
    request.nextUrl.pathname.startsWith(path)
  );

  if (isAuthPath && user) {
    const next = safeRedirectPath(request.nextUrl.searchParams.get("redirectTo"));
    return NextResponse.redirect(new URL(next, request.nextUrl.origin));
  }

  // New accounts pick a name before anything else, then carry on to the page
  // they opened (a pod invite, for one).
  const { pathname, search } = request.nextUrl;
  if (
    user &&
    request.method === "GET" &&
    request.cookies.get(SETUP_COOKIE)?.value !== user.id &&
    !SETUP_EXEMPT.some((path) => pathname === path || pathname.startsWith(`${path}/`))
  ) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarded_at")
      .eq("id", user.id)
      .maybeSingle();

    if (profile && !profile.onboarded_at) {
      const url = new URL("/welcome", request.nextUrl.origin);
      if (pathname !== "/") url.searchParams.set("next", pathname + search);
      const redirect = NextResponse.redirect(url);
      // Keep a session refreshed above
      supabaseResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
      return redirect;
    }
    if (profile) {
      supabaseResponse.cookies.set(SETUP_COOKIE, user.id, {
        httpOnly: true,
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     * - design-system (dev reference page)
     * - api/commanders (public card data, no session needed)
     */
    "/((?!_next/static|_next/image|favicon.ico|design-system|api/commanders|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
