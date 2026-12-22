"use client";

/**
 * `fetch` for this app's own API, with one behaviour added: a 401 sends the user
 * to the login page instead of surfacing as a generic failure.
 *
 * A session can end mid-visit — it expires, the password was changed on another
 * device, an admin revoked the role. Every caller would otherwise have to handle
 * that itself, and none of them did: the page showed "could not be loaded" and
 * sat there, giving no hint that signing in again was all it took.
 */

let redirecting = false;

/** Sends the browser to the login page, once, preserving where we were. */
function goToLogin(): void {
  // Several requests usually fail together (list + profile + thumbnails). Without
  // this guard each one would kick off its own navigation.
  if (redirecting || typeof window === "undefined") return;
  redirecting = true;

  const here = window.location.pathname + window.location.search;
  const target =
    here && here !== "/login"
      ? `/login?callbackUrl=${encodeURIComponent(here)}`
      : "/login";
  window.location.assign(target);
}

/**
 * Like `fetch`, but redirects to the login page on 401 and then never resolves —
 * callers do not have to special-case a response that is about to be replaced by
 * a page navigation.
 */
export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, init);

  if (res.status === 401) {
    goToLogin();
    // Park the promise. Resolving would run the caller's error branch and flash a
    // misleading toast over a page that is already navigating away.
    return new Promise<Response>(() => {});
  }

  return res;
}

/** Test seam — clears the once-only redirect guard. */
export function resetApiClientRedirectGuard(): void {
  redirecting = false;
}
