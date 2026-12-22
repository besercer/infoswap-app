import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock redis before importing rate-limit
vi.mock("@/lib/redis", () => ({
  redis: {
    connect: vi.fn().mockResolvedValue(undefined),
    zremrangebyscore: vi.fn().mockResolvedValue(0),
    zcard: vi.fn().mockResolvedValue(0),
    zadd: vi.fn().mockResolvedValue(1),
    pexpire: vi.fn().mockResolvedValue(1),
    zrange: vi.fn().mockResolvedValue([]),
  },
}));

import {
  checkRateLimit,
  isRateLimiterDegraded,
  LOGIN_RATE_LIMIT,
  MEGAPROMPT_RATE_LIMIT,
  REGISTER_RATE_LIMIT,
} from "@/lib/rate-limit";

function makeRequest(ip = "127.0.0.1") {
  return {
    headers: new Headers({ "x-forwarded-for": ip }),
  } as unknown as import("next/server").NextRequest;
}

describe("rate-limit config", () => {
  it("LOGIN_RATE_LIMIT has 1 minute window", () => {
    expect(LOGIN_RATE_LIMIT.windowMs).toBe(60 * 1000);
  });

  it("LOGIN_RATE_LIMIT allows 10 requests by default", () => {
    expect(LOGIN_RATE_LIMIT.maxRequests).toBe(10);
  });

  it("LOGIN_RATE_LIMIT has correct key prefix", () => {
    expect(LOGIN_RATE_LIMIT.keyPrefix).toBe("rl:login");
  });

  it("REGISTER_RATE_LIMIT has 1 hour window", () => {
    expect(REGISTER_RATE_LIMIT.windowMs).toBe(60 * 60 * 1000);
  });

  it("REGISTER_RATE_LIMIT allows 10 requests by default", () => {
    expect(REGISTER_RATE_LIMIT.maxRequests).toBe(10);
  });

  it("REGISTER_RATE_LIMIT has correct key prefix", () => {
    expect(REGISTER_RATE_LIMIT.keyPrefix).toBe("rl:register");
  });
});

describe("checkRateLimit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows request when under limit", async () => {
    const result = await checkRateLimit(makeRequest(), LOGIN_RATE_LIMIT);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(9);
  });

  it("blocks request when at limit", async () => {
    const { redis } = await import("@/lib/redis");
    vi.mocked(redis.zcard).mockResolvedValue(10);

    const result = await checkRateLimit(makeRequest(), LOGIN_RATE_LIMIT);
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
  });

  it("keys on the subject instead of the IP when one is given", async () => {
    const { redis } = await import("@/lib/redis");
    await checkRateLimit(makeRequest("1.2.3.4"), MEGAPROMPT_RATE_LIMIT, "user-42");
    expect(redis.zremrangebyscore).toHaveBeenCalledWith(
      "rl:megaprompt:user-42",
      expect.any(Number),
      expect.any(Number)
    );
  });

  it("uses IP from x-forwarded-for header", async () => {
    const { redis } = await import("@/lib/redis");
    await checkRateLimit(makeRequest("1.2.3.4"), LOGIN_RATE_LIMIT);
    expect(redis.zremrangebyscore).toHaveBeenCalledWith(
      "rl:login:1.2.3.4",
      expect.any(Number),
      expect.any(Number)
    );
  });

  it("buckets by the proxy-appended IP, not the client-supplied prefix", async () => {
    // The bypass this closes: nginx uses $proxy_add_x_forwarded_for, which
    // APPENDS the real address, so the first entry is whatever the client sent.
    // Keying on it let an attacker get a fresh allowance per forged value —
    // measured as 0 of 20 login attempts rate-limited.
    const { redis } = await import("@/lib/redis");
    vi.mocked(redis.zremrangebyscore).mockResolvedValue(0);
    vi.mocked(redis.zcard).mockResolvedValue(0);

    await checkRateLimit(makeRequest("10.0.0.1, 203.0.113.7"), LOGIN_RATE_LIMIT);
    await checkRateLimit(makeRequest("10.0.0.2, 203.0.113.7"), LOGIN_RATE_LIMIT);

    const keys = vi.mocked(redis.zremrangebyscore).mock.calls.map((call) => call[0]);
    expect(keys).toEqual(["rl:login:203.0.113.7", "rl:login:203.0.113.7"]);
  });

  it("falls back to the in-process limiter when Redis is down", async () => {
    // Used to fail open — every request allowed, brute-force protection silently
    // gone. Now the in-process window takes over and still enforces a limit.
    const { redis } = await import("@/lib/redis");
    const { resetMemoryRateLimit } = await import("@/lib/rate-limit-memory");
    resetMemoryRateLimit();
    vi.mocked(redis.zremrangebyscore).mockRejectedValue(new Error("Connection refused"));

    const first = await checkRateLimit(makeRequest("9.9.9.9"), LOGIN_RATE_LIMIT);
    expect(first.allowed).toBe(true);

    // Exhaust the budget on the fallback path.
    for (let i = 1; i < LOGIN_RATE_LIMIT.maxRequests; i++) {
      await checkRateLimit(makeRequest("9.9.9.9"), LOGIN_RATE_LIMIT);
    }

    const blocked = await checkRateLimit(makeRequest("9.9.9.9"), LOGIN_RATE_LIMIT);
    expect(blocked.allowed).toBe(false);
  });

  it("reports the limiter as degraded once Redis has failed", async () => {
    const { redis } = await import("@/lib/redis");
    const { resetMemoryRateLimit } = await import("@/lib/rate-limit-memory");
    resetMemoryRateLimit();
    vi.mocked(redis.zremrangebyscore).mockRejectedValue(new Error("Connection refused"));

    await checkRateLimit(makeRequest("8.8.8.8"), LOGIN_RATE_LIMIT);
    expect(isRateLimiterDegraded()).toBe(true);
  });

  it("clears the degraded flag once Redis answers again", async () => {
    const { redis } = await import("@/lib/redis");
    vi.mocked(redis.zremrangebyscore).mockResolvedValue(0);
    vi.mocked(redis.zcard).mockResolvedValue(0);

    await checkRateLimit(makeRequest("7.7.7.7"), LOGIN_RATE_LIMIT);
    expect(isRateLimiterDegraded()).toBe(false);
  });
});
