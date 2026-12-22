/**
 * Sanitises the `callbackUrl` the login page reads out of the query string.
 *
 * `apiFetch` puts the current path there when a request comes back 401, so the
 * user lands where they were after signing in again. The value is therefore
 * attacker-controllable via a crafted link, and anything but a same-origin path
 * would make the login form an open redirect.
 */
export function safeCallbackUrl(raw: string | null | undefined): string {
  if (!raw) return "/";
  // Must be a path on this origin: one leading slash, and not "//host" or
  // "/\host", both of which browsers resolve as protocol-relative URLs.
  if (!raw.startsWith("/")) return "/";
  if (raw.startsWith("//") || raw.startsWith("/\\")) return "/";
  // A scheme cannot appear in a path, but a mangled input might still carry one.
  if (/^\/+[a-z][a-z0-9+.-]*:/i.test(raw)) return "/";
  return raw;
}
