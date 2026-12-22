import { describe, it, expect, vi, afterEach } from "vitest";
import {
  getClientIp,
  parseTrustedProxyCount,
  DEFAULT_TRUSTED_PROXY_COUNT,
  UNKNOWN_IP,
} from "./client-ip";

const h = (init: Record<string, string>) => new Headers(init);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getClientIp", () => {
  it("takes the last entry behind one proxy", () => {
    // What nginx produces: "<client-supplied>, <real>".
    expect(getClientIp(h({ "x-forwarded-for": "10.0.0.1, 203.0.113.7" }), 1)).toBe("203.0.113.7");
  });

  it("ignores a spoofed prefix no matter how long", () => {
    // This is the bypass: the client controls everything left of nginx's entry.
    const spoofed = "1.1.1.1, 2.2.2.2, 3.3.3.3, 203.0.113.7";
    expect(getClientIp(h({ "x-forwarded-for": spoofed }), 1)).toBe("203.0.113.7");
  });

  it("gives the same answer as the header rotates its spoofable part", () => {
    const a = getClientIp(h({ "x-forwarded-for": "10.0.0.1, 203.0.113.7" }), 1);
    const b = getClientIp(h({ "x-forwarded-for": "10.0.0.2, 203.0.113.7" }), 1);
    const c = getClientIp(h({ "x-forwarded-for": "evil, 203.0.113.7" }), 1);
    expect(new Set([a, b, c]).size).toBe(1);
  });

  it("counts back further with two proxies", () => {
    expect(
      getClientIp(h({ "x-forwarded-for": "10.0.0.1, 198.51.100.5, 203.0.113.7" }), 2)
    ).toBe("198.51.100.5");
  });

  it("handles a single-entry header", () => {
    expect(getClientIp(h({ "x-forwarded-for": "203.0.113.7" }), 1)).toBe("203.0.113.7");
  });

  it("tolerates whitespace and empty segments", () => {
    expect(getClientIp(h({ "x-forwarded-for": " 10.0.0.1 ,, 203.0.113.7 " }), 1)).toBe("203.0.113.7");
  });

  it("does not run off the front when there are fewer entries than proxies", () => {
    expect(getClientIp(h({ "x-forwarded-for": "203.0.113.7" }), 3)).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip when there is no forwarded header", () => {
    expect(getClientIp(h({ "x-real-ip": "203.0.113.9" }), 1)).toBe("203.0.113.9");
  });

  it("ignores X-Forwarded-For entirely when the app is exposed directly", () => {
    // With no proxy in front, every one of these headers is attacker-supplied.
    expect(getClientIp(h({ "x-forwarded-for": "1.2.3.4" }), 0)).toBe(UNKNOWN_IP);
    expect(getClientIp(h({ "x-real-ip": "1.2.3.4" }), 0)).toBe(UNKNOWN_IP);
  });

  it("returns the unknown bucket when no header is present", () => {
    expect(getClientIp(h({}), 1)).toBe(UNKNOWN_IP);
  });
});

describe("parseTrustedProxyCount", () => {
  it("defaults when unset", () => {
    expect(parseTrustedProxyCount(undefined)).toBe(DEFAULT_TRUSTED_PROXY_COUNT);
    expect(parseTrustedProxyCount("")).toBe(DEFAULT_TRUSTED_PROXY_COUNT);
  });

  it("accepts 0 for a directly exposed app", () => {
    expect(parseTrustedProxyCount("0")).toBe(0);
  });

  it("accepts a positive count", () => {
    expect(parseTrustedProxyCount("2")).toBe(2);
  });

  it("falls back on nonsense rather than throwing", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(parseTrustedProxyCount("-1")).toBe(DEFAULT_TRUSTED_PROXY_COUNT);
    expect(parseTrustedProxyCount("abc")).toBe(DEFAULT_TRUSTED_PROXY_COUNT);
  });
});
