/**
 * In-process sliding-window rate limiter.
 *
 * Stand-in for Redis when Redis cannot be reached. It is not shared between
 * processes, so with more than one app instance the effective limit becomes
 * per-instance rather than global — still bounded, still protective, and vastly
 * better than the alternative of waving every request through.
 *
 * Kept free of Redis and next/server imports so it can be unit-tested without a
 * running Redis. See ADR-009.
 */

interface Bucket {
  /** Request timestamps (epoch millis) inside the window, oldest first. */
  hits: number[];
  /** The limit this key was last measured against, needed during eviction. */
  max: number;
}

const buckets = new Map<string, Bucket>();

/**
 * Ceiling on tracked keys. The key is derived from a client-controlled IP header,
 * so without a cap a spoofing client could grow this map without bound —
 * Unbounded in-memory structures are not acceptable here.
 */
export const MAX_TRACKED_KEYS = 10_000;

/** Drops timestamps that have fallen out of the window. */
function prune(hits: number[], windowStart: number): number[] {
  let firstLive = 0;
  while (firstLive < hits.length && hits[firstLive] <= windowStart) {
    firstLive += 1;
  }
  return firstLive === 0 ? hits : hits.slice(firstLive);
}

/**
 * Brings the map back under the cap.
 *
 * Eviction order matters for correctness, not just memory. Evicting a key that is
 * currently AT its limit would hand that client a fresh allowance — so a client
 * spoofing thousands of source IPs could flush its own blocked record and keep
 * going. Hence the three tiers: dead keys first, then keys with budget left,
 * and only as a last resort keys that are at their limit.
 */
function evict(windowStart: number): void {
  for (const [key, bucket] of buckets) {
    const live = prune(bucket.hits, windowStart);
    if (live.length === 0) buckets.delete(key);
  }
  if (buckets.size <= MAX_TRACKED_KEYS) return;

  // Map preserves insertion order and every hit re-inserts, so iteration runs
  // least-recently-used first.
  let excess = buckets.size - MAX_TRACKED_KEYS;
  for (const [key, bucket] of buckets) {
    if (excess === 0) break;
    if (prune(bucket.hits, windowStart).length < bucket.max) {
      buckets.delete(key);
      excess -= 1;
    }
  }

  // Every remaining key is at its limit — we are being flooded from more than
  // MAX_TRACKED_KEYS distinct addresses at once. The memory bound has to win.
  for (const key of buckets.keys()) {
    if (excess === 0) break;
    buckets.delete(key);
    excess -= 1;
  }
}

export interface MemoryRateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

/**
 * Records a request against `key` and reports whether it may proceed.
 *
 * `now` is injectable so the window can be exercised in tests without waiting.
 */
export function checkMemoryRateLimit(
  key: string,
  windowMs: number,
  maxRequests: number,
  now: number = Date.now()
): MemoryRateLimitResult {
  const windowStart = now - windowMs;
  const live = prune(buckets.get(key)?.hits ?? [], windowStart);

  // Re-insert on every path, blocked included, so a client that keeps hammering
  // stays recently-used rather than aging towards eviction.
  if (live.length >= maxRequests) {
    buckets.delete(key);
    buckets.set(key, { hits: live, max: maxRequests });
    return { allowed: false, remaining: 0, resetAt: live[0] + windowMs };
  }

  live.push(now);
  buckets.delete(key);
  buckets.set(key, { hits: live, max: maxRequests });

  if (buckets.size > MAX_TRACKED_KEYS) evict(windowStart);

  return {
    allowed: true,
    remaining: maxRequests - live.length,
    resetAt: now + windowMs,
  };
}

/** Test seam — drops all tracked state. */
export function resetMemoryRateLimit(): void {
  buckets.clear();
}

/** Test seam — how many keys are currently tracked. */
export function trackedKeyCount(): number {
  return buckets.size;
}
