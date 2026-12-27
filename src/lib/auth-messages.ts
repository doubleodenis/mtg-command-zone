export const PASSWORD_RULE = "At least 6 characters, with a lowercase letter, a capital and a number.";

export function passwordProblem(password: string): string | null {
  const strong = password.length >= 6 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /[0-9]/.test(password);
  return strong ? null : PASSWORD_RULE;
}

/** What went wrong with a link or provider sign-in, from /auth/callback. */
export function callbackErrorMessage(code: string | null, forgotPassword: boolean): string | null {
  switch (code) {
    case null:
      return null;
    case "other_browser":
      return forgotPassword
        ? "Open the reset link in the browser you asked for it from, or send a new one here."
        : "Your email is confirmed. Log in to continue.";
    case "link_expired":
      return "That link has expired or was already used.";
    default:
      return "Sign in didn't work. Try again.";
  }
}

/** Supabase's sign-in errors, in our words where they're common. */
export function authErrorMessage(error: { code?: string; message: string }): string {
  switch (error.code) {
    case "invalid_credentials":
      return "Wrong email or password.";
    case "email_not_confirmed":
      return "Confirm your email first. Check your inbox for the link.";
    case "user_already_exists":
    case "email_exists":
      return "That email already has an account. Log in instead.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many tries. Wait a few minutes and try again.";
    case "same_password":
      return "That's already your password. Pick a different one.";
    case "reauthentication_needed":
      return "Log out and back in, then change your password.";
    default:
      return error.message;
  }
}
