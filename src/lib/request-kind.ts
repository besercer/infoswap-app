/**
 * Tells a browser navigation apart from a programmatic request.
 *
 * Unauthenticated `/api/*` requests answer 401 JSON, because redirecting an XHR
 * to the login page makes `fetch` report success with an HTML body (#70). But
 * not every `/api/*` request comes from `fetch`: the PWA Share Target is declared
 * in manifest.json as `POST /api/share` and arrives as a real navigation from the
 * operating system's share sheet. Answering that with JSON puts
 * `{"error":"Nicht authentifiziert"}` on screen as plain text.
 *
 * So: navigations get the login page, everything else gets JSON.
 */
export function isBrowserNavigation(headers: Headers): boolean {
  // Set by every current browser on top-level navigations, and never on fetch().
  if (headers.get("sec-fetch-mode") === "navigate") return true;

  // Fallback for clients that omit Sec-Fetch-*. fetch() defaults to
  // "Accept: */*", so requiring text/html specifically keeps XHR out.
  return (headers.get("accept") ?? "").includes("text/html");
}
