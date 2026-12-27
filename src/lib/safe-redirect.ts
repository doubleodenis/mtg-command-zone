/**
 * The path to open after signing in. It comes from the address bar, so
 * anything that would leave the site falls back to home.
 */
export function safeRedirectPath(value: string | null | undefined, fallback = "/"): string {
  if (!value || !value.startsWith("/")) return fallback;
  try {
    const base = "http://internal.invalid";
    const url = new URL(value, base);
    const path = url.pathname + url.search + url.hash;
    if (url.origin !== base || path.startsWith("//")) return fallback;
    return path;
  } catch {
    return fallback;
  }
}
