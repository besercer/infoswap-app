import { auth } from "@/lib/auth";
import { NextResponse, type NextRequest } from "next/server";
import { isBrowserNavigation } from "@/lib/request-kind";

const PUBLIC_PATHS = ["/login", "/register", "/api/auth", "/api/health", "/datenschutz", "/impressum"];

const IS_DEV = process.env.NODE_ENV === "development";

/**
 * Files that must be reachable without a session.
 *
 * `/sw.js` in particular: it was falling through to the auth check, so a
 * logged-out visitor asking for the service worker got a 307 to /login and the
 * registration failed outright. Once a session expired, the browser's periodic
 * update fetch hit the same redirect — which is what surfaced in the console as
 * "The script resource is behind a redirect, which is disallowed."
 *
 * The PWA is supposed to install before anyone signs in; that is the point of an
 * offline shell. None of these expose user data.
 */
const PUBLIC_ASSET_PATHS = ["/sw.js", "/robots.txt", "/sitemap.xml"];
const PUBLIC_ASSET_PREFIXES = ["/_next", "/favicon", "/icon", "/manifest", "/apple"];

function isPublicAsset(pathname: string): boolean {
  return (
    PUBLIC_ASSET_PATHS.includes(pathname) ||
    PUBLIC_ASSET_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

/**
 * A fresh base64 nonce per request.
 *
 * `crypto.getRandomValues` + `btoa` rather than `Buffer`, which is not part of
 * the Edge runtime this middleware runs in.
 */
function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/**
 * Builds the Content-Security-Policy.
 *
 * `script-src` is nonce-based. It used to carry `'unsafe-inline'` in production
 * — with a TODO next to it — which meant any injected `<script>` would simply
 * run and the policy bought nothing against XSS. Next.js stamps the nonce onto
 * its own bootstrap scripts when it finds it on the *request* headers, and
 * `'strict-dynamic'` lets those scripts load the chunks they need.
 *
 * `style-src` deliberately keeps `'unsafe-inline'`. React writes `style={{…}}`
 * as a style attribute (the storage bar, for one), and style attributes cannot
 * carry a nonce. Inline styles cannot execute code, so this is a much smaller
 * exposure than inline scripts were.
 */
function buildCsp(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${IS_DEV ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${IS_DEV ? " ws://localhost:3000" : ""}`,
    // No plugins, ever. Missing before, and object-src does not fall back to
    // default-src in older engines.
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(IS_DEV ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

/**
 * Headers that belong on every response, including the branches that previously
 * returned bare: the static-asset pass-through and the 403 for non-admins.
 */
function addSecurityHeaders(response: NextResponse, csp?: string): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  // Nothing here uses these; deny them so an injected iframe or script cannot.
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()"
  );
  if (csp) response.headers.set("Content-Security-Policy", csp);
  return response;
}

/**
 * Passes the nonce down to the renderer.
 *
 * Next.js reads the nonce off the CSP on the *request* headers — setting it only
 * on the response would leave its own inline bootstrap script unsigned, and the
 * browser would then block it. This is also why every page is dynamically
 * rendered now: a prerendered shell cannot carry a per-request nonce.
 */
function nextWithNonce(request: NextRequest, nonce: string, csp: string): NextResponse {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const nonce = generateNonce();
  const csp = buildCsp(nonce);

  // Allow public paths
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return addSecurityHeaders(nextWithNonce(req, nonce, csp), csp);
  }

  // Static files and manifest. These used to return without a single security
  // header; a nonce is pointless for them, the rest is not.
  if (isPublicAsset(pathname)) {
    return addSecurityHeaders(NextResponse.next());
  }

  // Unauthenticated. An API route must say so in JSON: redirecting one is worse
  // than useless, because fetch() follows the redirect, gets 200 and an HTML
  // login page, and reports res.ok === true. The caller then throws inside
  // res.json() and shows "could not be loaded" on a page that is actually just
  // logged out.
  if (!req.auth) {
    // ...but only for programmatic requests. POST /api/share is the PWA Share
    // Target from manifest.json and arrives as a real navigation from the OS
    // share sheet; answering that with JSON would print the error object on
    // screen as plain text.
    if (pathname.startsWith("/api/") && !isBrowserNavigation(req.headers)) {
      return addSecurityHeaders(
        NextResponse.json(
          { error: "Nicht authentifiziert", errorCode: "UNAUTHENTICATED" },
          { status: 401 }
        )
      );
    }
    return addSecurityHeaders(NextResponse.redirect(new URL("/login", req.url)));
  }

  // Admin-only routes. A fast-path deny only: the token's role can be stale, so
  // the binding check is requireAdmin() in the handler. See ADR-007.
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    if (req.auth.user?.role !== "admin") {
      return addSecurityHeaders(
        NextResponse.json({ error: "Keine Berechtigung" }, { status: 403 })
      );
    }
  }

  // API routes get the other security headers but NOT the app CSP. Setting it
  // here overwrote the far stricter policy the SVG thumbnail sets on its own
  // response: user-supplied SVG was being served back under `script-src 'self'
  // 'unsafe-inline'` instead of its intended `default-src 'none'`. Nothing here
  // renders as a document except that one route, which sandboxes itself.
  if (pathname.startsWith("/api/")) {
    return addSecurityHeaders(NextResponse.next());
  }

  return addSecurityHeaders(nextWithNonce(req, nonce, csp), csp);
});

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
