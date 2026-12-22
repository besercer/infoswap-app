import { describe, it, expect } from "vitest";
import { isSessionCurrent } from "./session-validity";

describe("isSessionCurrent", () => {
  const rowValidFrom = new Date("2026-08-08T12:00:00.000Z");

  it("accepts a token whose claim matches the row exactly", () => {
    expect(isSessionCurrent(rowValidFrom.getTime(), rowValidFrom)).toBe(true);
  });

  it("rejects a token minted before the cut-off was bumped", () => {
    // The shape of a password change: the row moved forward, the token did not.
    const beforeBump = rowValidFrom.getTime() - 1;
    expect(isSessionCurrent(beforeBump, rowValidFrom)).toBe(false);
  });

  it("rejects a token minted a full session lifetime ago", () => {
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    expect(isSessionCurrent(rowValidFrom.getTime() - sevenDays, rowValidFrom)).toBe(false);
  });

  it("rejects a claim that sits ahead of the row", () => {
    // The column only moves forward, so this token was never issued against it.
    expect(isSessionCurrent(rowValidFrom.getTime() + 1000, rowValidFrom)).toBe(false);
  });

  it("rejects a token without the claim (issued before the field existed)", () => {
    expect(isSessionCurrent(undefined, rowValidFrom)).toBe(false);
    expect(isSessionCurrent(null, rowValidFrom)).toBe(false);
  });

  it("rejects non-finite claims", () => {
    expect(isSessionCurrent(NaN, rowValidFrom)).toBe(false);
    expect(isSessionCurrent(Infinity, rowValidFrom)).toBe(false);
  });

  it("ignores sub-millisecond drift by comparing epoch millis", () => {
    // Postgres stores microseconds; Date.getTime() truncates to millis on both
    // sides, so a round-tripped row still matches its own token.
    const roundTripped = new Date(rowValidFrom.toISOString());
    expect(isSessionCurrent(rowValidFrom.getTime(), roundTripped)).toBe(true);
  });
});
