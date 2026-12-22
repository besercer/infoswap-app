import { describe, it, expect, vi, afterEach } from "vitest";
import {
  parseQuotaMb,
  defaultStorageQuotaBytes,
  FALLBACK_STORAGE_QUOTA_MB,
} from "./storage-quota";

describe("parseQuotaMb", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reads a positive integer", () => {
    expect(parseQuotaMb("250")).toBe(250);
    expect(parseQuotaMb("1")).toBe(1);
  });

  it("falls back when unset or blank", () => {
    expect(parseQuotaMb(undefined)).toBe(FALLBACK_STORAGE_QUOTA_MB);
    expect(parseQuotaMb("")).toBe(FALLBACK_STORAGE_QUOTA_MB);
    expect(parseQuotaMb("   ")).toBe(FALLBACK_STORAGE_QUOTA_MB);
  });

  it("falls back on values that would lock users out, and says so", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(parseQuotaMb("0")).toBe(FALLBACK_STORAGE_QUOTA_MB);
    expect(parseQuotaMb("-100")).toBe(FALLBACK_STORAGE_QUOTA_MB);
    expect(warn).toHaveBeenCalled();
  });

  it("falls back on non-integers rather than throwing", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    // A typo in an env file should not stop the app from starting.
    expect(parseQuotaMb("abc")).toBe(FALLBACK_STORAGE_QUOTA_MB);
    expect(parseQuotaMb("10.5")).toBe(FALLBACK_STORAGE_QUOTA_MB);
    expect(parseQuotaMb("1e3")).toBe(1000); // Number() accepts this, and it is an integer
  });
});

describe("defaultStorageQuotaBytes", () => {
  const original = process.env.DEFAULT_STORAGE_QUOTA_MB;
  afterEach(() => {
    if (original === undefined) delete process.env.DEFAULT_STORAGE_QUOTA_MB;
    else process.env.DEFAULT_STORAGE_QUOTA_MB = original;
    vi.restoreAllMocks();
  });

  it("converts the configured megabytes to bytes", () => {
    process.env.DEFAULT_STORAGE_QUOTA_MB = "250";
    expect(defaultStorageQuotaBytes()).toBe(250 * 1024 * 1024);
  });

  it("matches the Prisma default when unconfigured", () => {
    delete process.env.DEFAULT_STORAGE_QUOTA_MB;
    expect(defaultStorageQuotaBytes()).toBe(524288000);
  });
});
