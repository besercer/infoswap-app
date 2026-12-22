/**
 * Works out the caller's IP from proxy headers.
 *
 * `X-Forwarded-For` is a list, and only its right-hand end is trustworthy. The
 * shipped nginx config uses `$proxy_add_x_forwarded_for`, which **appends** the
 * connecting address to whatever the client already sent:
 *
 *     client sends:  X-Forwarded-For: 10.0.0.1
 *     nginx makes:   X-Forwarded-For: 10.0.0.1, 203.0.113.7
 *                                     ^client-supplied  ^real
 *
 * Reading `[0]` therefore read a value the client chose. Measured against the
 * running server: 20 login attempts rotating that first entry produced zero 429s,
 * while 20 with a fixed header hit the limit 10 times — the login rate limit was
 * bypassable outright.
 *
 * Counting from the right by the number of proxies we actually sit behind fixes
 * it: with one proxy the real address is the last entry, and a client cannot
 * append past nginx.
 */

/** Matches the single nginx in deploy/nginx-infoswap.conf. */
export const DEFAULT_TRUSTED_PROXY_COUNT = 1;

/** Bucket used when no usable address can be determined. */
export const UNKNOWN_IP = "unknown";

export function parseTrustedProxyCount(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return DEFAULT_TRUSTED_PROXY_COUNT;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) {
    console.warn(
      `[config] TRUSTED_PROXY_COUNT="${raw}" is not a non-negative integer, ` +
        `using ${DEFAULT_TRUSTED_PROXY_COUNT}`
    );
    return DEFAULT_TRUSTED_PROXY_COUNT;
  }
  return parsed;
}

/**
 * The client address, or `UNKNOWN_IP`.
 *
 * `trustedProxies` is how many reverse proxies sit in front of the app, each
 * appending one entry. 0 means the app is exposed directly, in which case
 * `X-Forwarded-For` is entirely attacker-controlled and is ignored.
 */
export function getClientIp(
  headers: Headers,
  trustedProxies: number = parseTrustedProxyCount(process.env.TRUSTED_PROXY_COUNT)
): string {
  if (trustedProxies > 0) {
    const forwarded = headers.get("x-forwarded-for");
    if (forwarded) {
      const parts = forwarded
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);

      // Count from the right. If the client sent fewer entries than we expect
      // proxies, the leftmost entry is the earliest one a proxy wrote — still
      // better than trusting whatever came first.
      const index = Math.max(0, parts.length - trustedProxies);
      const candidate = parts[index];
      if (candidate) return candidate;
    }
  }

  // nginx sets X-Real-IP from $remote_addr, overwriting anything the client sent,
  // so behind the shipped config this is trustworthy. Without a proxy it is not,
  // which is why it is only a fallback.
  const realIp = headers.get("x-real-ip")?.trim();
  if (trustedProxies > 0 && realIp) return realIp;

  return UNKNOWN_IP;
}
