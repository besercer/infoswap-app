import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { redis } from "@/lib/redis";
import { isRateLimiterDegraded, noteRedisReachable } from "@/lib/rate-limit";

export async function GET() {
  const checks: Record<string, string> = {};

  try {
    await db.$queryRaw`SELECT 1`;
    checks.database = "ok";
  } catch {
    checks.database = "error";
  }

  try {
    await redis.connect().catch(() => {});
    await redis.ping();
    checks.redis = "ok";
    // A reachable Redis means the limiter is no longer running off its in-process
    // fallback; clear the flag so recovery is not gated on the next login.
    noteRedisReachable();
  } catch {
    checks.redis = "error";
  }

  // Reported separately from `redis`: the limiter keeps working off an in-process
  // window when Redis is gone, so this says whether brute-force protection is
  // still shared across instances — not merely whether Redis answers a PING.
  checks.rateLimiter = isRateLimiterDegraded() ? "degraded" : "ok";

  const allOk = Object.values(checks).every((v) => v === "ok");

  return NextResponse.json(
    { status: allOk ? "ok" : "degraded", checks, timestamp: new Date().toISOString() },
    { status: allOk ? 200 : 503 }
  );
}
