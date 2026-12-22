import { describe, it, expect } from "vitest";
import { expiryToDate } from "@/components/expiry-select";

describe("expiryToDate", () => {
  it("returns undefined for empty string", () => {
    expect(expiryToDate("")).toBeUndefined();
  });

  it("returns ISO string ~1h in the future for '1h'", () => {
    const result = expiryToDate("1h")!;
    const date = new Date(result);
    const diff = date.getTime() - Date.now();
    // Should be ~1 hour (3600000ms) with small tolerance
    expect(diff).toBeGreaterThan(3500000);
    expect(diff).toBeLessThan(3700000);
  });

  it("returns ISO string ~24h in the future for '24h'", () => {
    const result = expiryToDate("24h")!;
    const date = new Date(result);
    const diff = date.getTime() - Date.now();
    expect(diff).toBeGreaterThan(86000000);
    expect(diff).toBeLessThan(86800000);
  });

  it("returns ISO string ~7d in the future for '7d'", () => {
    const result = expiryToDate("7d")!;
    const date = new Date(result);
    const diff = date.getTime() - Date.now();
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    expect(diff).toBeGreaterThan(sevenDays - 100000);
    expect(diff).toBeLessThan(sevenDays + 100000);
  });

  it("returns ISO string ~30d in the future for '30d'", () => {
    const result = expiryToDate("30d")!;
    const date = new Date(result);
    const diff = date.getTime() - Date.now();
    const thirtyDays = 30 * 24 * 60 * 60 * 1000;
    expect(diff).toBeGreaterThan(thirtyDays - 100000);
    expect(diff).toBeLessThan(thirtyDays + 100000);
  });

  it("returns valid ISO date string", () => {
    const result = expiryToDate("1h")!;
    expect(() => new Date(result)).not.toThrow();
    expect(new Date(result).toISOString()).toBe(result);
  });
});
