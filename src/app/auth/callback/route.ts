import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import { safeRedirectPath } from "@/lib/safe-redirect";

const EMAIL_LINK_TYPES: EmailOtpType[] = ["signup", "email", "recovery", "invite", "magiclink", "email_change"];

/** Where Supabase sends people back after Discord, Google or an email link. */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const next = safeRedirectPath(searchParams.get("next"));

  // Behind Netlify the request's own origin is internal
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0] ?? "https";
  const site =
    process.env.NODE_ENV !== "development" && forwardedHost ? `${forwardedProto}://${forwardedHost}` : origin;

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const linkType = EMAIL_LINK_TYPES.find((type) => type === searchParams.get("type"));

  let failure = searchParams.get("error_code") === "otp_expired" ? "link_expired" : "auth_callback_error";

  if (code || (tokenHash && linkType)) {
    const supabase = await createClient();
    const { error } =
      tokenHash && linkType
        ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type: linkType })
        : await supabase.auth.exchangeCodeForSession(code ?? "");

    // The profile already exists: the database makes it with the account, and
    // the middleware sends new players to /welcome to fill it in.
    if (!error) return NextResponse.redirect(`${site}${next}`);

    logger.supabaseError("auth callback", error, { next });
    if (tokenHash) {
      failure = "link_expired";
    } else if (error.name === "AuthPKCECodeVerifierMissingError" || /code verifier/i.test(error.message)) {
      // The email link was opened in a different browser from the one that
      // asked for it. Supabase has confirmed the email by now, but only the
      // first browser can be signed in from this link.
      failure = "other_browser";
    }
  }

  const login = new URL("/login", site);
  login.searchParams.set("error", failure);
  if (next !== "/") login.searchParams.set("redirectTo", next);
  return NextResponse.redirect(login);
}
