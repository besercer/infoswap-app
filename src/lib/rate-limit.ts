import { redis } from "@/lib/redis";
import { checkMemoryRateLimit } from "@/lib/rate-limit-memory";
import { getClientIp } from "@/lib/client-ip";
import { NextRequest, NextResponse } from "next/server";

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}

/**
 * Whether the last attempt to reach Redis failed. Read by the health endpoint so
 * a degraded limiter is visible instead of silent.
 */
let redisDegraded = false;
let lastDegradedLogAt = 0;
const DEGRADED_LOG_INTERVAL_MS = 60_000;

export function isRateLimiterDegraded(): boolean {
  return redisDegraded;
}

/**
 * Records that Redis was just observed working.
 *
 * The flag is otherwise only cleared by a successful `checkRateLimit`, which on a
 * quiet system may not happen for hours — the health endpoint would keep
 * reporting 503 long after Redis came back, and a container healthcheck would
 * stay red. The health route pings Redis anyway, so it can settle this.
 */
export function noteRedisReachable(): void {
  redisDegraded = false;
}

/**
 * Logs at most once a minute. A Redis outage would otherwise emit one line per
 * request and bury everything else in the log.
 */
function reportDegraded(error: unknown): void {
  redisDegraded = true;
  const now = Date.now();
  if (now - lastDegradedLogAt < DEGRADED_LOG_INTERVAL_MS) return;
  lastDegradedLogAt = now;
  console.error(
    "[rate-limit] Redis unreachable, falling back to the in-process limiter " +
      "(per-instance, not shared):",
    error
  );
}

/**
 * Counts the request against `config`. By default the bucket is the client IP;
 * pass `subject` (e.g. a user id) to limit an authenticated action per account
 * instead, so one user cannot spend another's allowance behind a shared NAT.
 */
export async function checkRateLimit(
  request: NextRequest,
  config: RateLimitConfig,
  subject?: string
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  // getClientIp counts from the RIGHT of X-Forwarded-For. Taking [0] read a
  // value the client picked, which made this limit bypassable by rotating the
  // header — see src/lib/client-ip.ts.
  const bucket = subject ?? getClientIp(request.headers);

  const key = `${config.keyPrefix}:${bucket}`;
  const now = Date.now();
  const windowStart = now - config.windowMs;

  try {
    await redis.connect().catch(() => {});

    // Remove expired entries
    await redis.zremrangebyscore(key, 0, windowStart);

    // Count current window
    const count = await redis.zcard(key);

    if (count >= config.maxRequests) {
      const oldestEntry = await redis.zrange(key, 0, 0, "WITHSCORES");
      const resetAt = oldestEntry.length >= 2
        ? parseInt(oldestEntry[1], 10) + config.windowMs
        : now + config.windowMs;

      return { allowed: false, remaining: 0, resetAt };
    }

    // Add new entry
    await redis.zadd(key, now, `${now}:${Math.random()}`);
    await redis.pexpire(key, config.windowMs);

    redisDegraded = false;

    return {
      allowed: true,
      remaining: config.maxRequests - count - 1,
      resetAt: now + config.windowMs,
    };
  } catch (error) {
    // Redis is unreachable. Waving the request through would delete the only
    // brute-force protection these endpoints have, and silently — the previous
    // behaviour. Refusing everything instead would turn a Redis hiccup into a
    // total login lockout. So fall back to an in-process window: same protection
    // for the single-instance deployment docker-compose describes, degraded to
    // per-instance limits if there are several. See ADR-009.
    reportDegraded(error);
    return checkMemoryRateLimit(key, config.windowMs, config.maxRequests, now);
  }
}

export function rateLimitResponse(resetAt: number): NextResponse {
  const retryAfter = Math.ceil((resetAt - Date.now()) / 1000);
  return NextResponse.json(
    { error: `Zu viele Anfragen. Versuche es in ${retryAfter} Sekunden erneut.` },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfter),
      },
    }
  );
}

export const LOGIN_RATE_LIMIT: RateLimitConfig = {
  windowMs: 60 * 1000, // 1 minute
  maxRequests: parseInt(process.env.RATE_LIMIT_LOGIN_PER_MIN ?? "10", 10),
  keyPrefix: "rl:login",
};

export const REGISTER_RATE_LIMIT: RateLimitConfig = {
  windowMs: 60 * 60 * 1000, // 1 hour
  maxRequests: parseInt(process.env.RATE_LIMIT_REGISTER_PER_HOUR ?? "10", 10),
  keyPrefix: "rl:register",
};

// Each generation is a paid call to an external model, so this caps cost per
// account rather than guarding against brute force.
export const MEGAPROMPT_RATE_LIMIT: RateLimitConfig = {
  windowMs: 60 * 60 * 1000, // 1 hour
  maxRequests: parseInt(process.env.RATE_LIMIT_MEGAPROMPT_PER_HOUR ?? "10", 10),
  keyPrefix: "rl:megaprompt",
};
