import { describe, it, expect, beforeEach } from "vitest";
import {
  checkMemoryRateLimit,
  resetMemoryRateLimit,
  trackedKeyCount,
  MAX_TRACKED_KEYS,
} from "./rate-limit-memory";

describe("checkMemoryRateLimit", () => {
  beforeEach(() => {
    resetMemoryRateLimit();
  });

  const WINDOW = 60_000;
  const MAX = 3;

  it("allows requests up to the limit and counts down", () => {
    const t = 1_000_000;
    expect(checkMemoryRateLimit("k", WINDOW, MAX, t)).toMatchObject({
      allowed: true,
      remaining: 2,
    });
    expect(checkMemoryRateLimit("k", WINDOW, MAX, t + 1)).toMatchObject({
      allowed: true,
      remaining: 1,
    });
    expect(checkMemoryRateLimit("k", WINDOW, MAX, t + 2)).toMatchObject({
      allowed: true,
      remaining: 0,
    });
  });

  it("blocks the request that exceeds the limit", () => {
    const t = 1_000_000;
    for (let i = 0; i < MAX; i++) checkMemoryRateLimit("k", WINDOW, MAX, t + i);

    const blocked = checkMemoryRateLimit("k", WINDOW, MAX, t + MAX);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });

  it("reports when the window frees up again", () => {
    const t = 1_000_000;
    for (let i = 0; i < MAX; i++) checkMemoryRateLimit("k", WINDOW, MAX, t);

    const blocked = checkMemoryRateLimit("k", WINDOW, MAX, t + 1);
    // The oldest of the three hits ages out one window after it was recorded.
    expect(blocked.resetAt).toBe(t + WINDOW);
  });

  it("slides: requests that aged out stop counting", () => {
    const t = 1_000_000;
    for (let i = 0; i < MAX; i++) checkMemoryRateLimit("k", WINDOW, MAX, t);
    expect(checkMemoryRateLimit("k", WINDOW, MAX, t + 1).allowed).toBe(false);

    // One millisecond past the window the three hits are gone.
    expect(checkMemoryRateLimit("k", WINDOW, MAX, t + WINDOW + 1).allowed).toBe(true);
  });

  it("keeps separate budgets per key", () => {
    const t = 1_000_000;
    for (let i = 0; i < MAX; i++) checkMemoryRateLimit("a", WINDOW, MAX, t);
    expect(checkMemoryRateLimit("a", WINDOW, MAX, t).allowed).toBe(false);
    expect(checkMemoryRateLimit("b", WINDOW, MAX, t).allowed).toBe(true);
  });

  it("stays bounded when flooded with distinct keys", () => {
    // The key comes from a client-controlled IP header, so a spoofing client must
    // not be able to grow the map without limit.
    const t = 1_000_000;
    for (let i = 0; i < MAX_TRACKED_KEYS + 500; i++) {
      checkMemoryRateLimit(`ip-${i}`, WINDOW, MAX, t);
    }
    expect(trackedKeyCount()).toBeLessThanOrEqual(MAX_TRACKED_KEYS);
  });

  it("drops keys whose window has fully aged out", () => {
    const t = 1_000_000;
    for (let i = 0; i < MAX_TRACKED_KEYS + 1; i++) {
      checkMemoryRateLimit(`old-${i}`, WINDOW, MAX, t);
    }
    // A later request past the window triggers the sweep; the stale keys go.
    checkMemoryRateLimit("fresh", WINDOW, MAX, t + WINDOW * 2);
    expect(trackedKeyCount()).toBeLessThan(MAX_TRACKED_KEYS);
  });

  it("does not hand a blocked key a fresh allowance by evicting it", () => {
    const t = 1_000_000;
    for (let i = 0; i < MAX; i++) checkMemoryRateLimit("attacker", WINDOW, MAX, t);
    // Flood with other keys to force eviction pressure.
    for (let i = 0; i < MAX_TRACKED_KEYS + 100; i++) {
      checkMemoryRateLimit(`noise-${i}`, WINDOW, MAX, t);
    }
    expect(checkMemoryRateLimit("attacker", WINDOW, MAX, t).allowed).toBe(false);
  });
});
