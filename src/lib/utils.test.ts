import { describe, it, expect, vi, afterEach } from "vitest";
import { cn, formatBytes, formatRelativeTime, formatSubitemCount } from "./utils";

describe("cn", () => {
  it("merges simple class names", () => {
    expect(cn("px-2", "py-1")).toBe("px-2 py-1");
  });

  it("deduplicates conflicting Tailwind classes (last wins)", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
  });

  it("handles conditional classes via clsx syntax", () => {
    expect(cn("base", false && "hidden", "visible")).toBe("base visible");
  });

  it("handles undefined and null inputs", () => {
    expect(cn("base", undefined, null, "end")).toBe("base end");
  });

  it("returns empty string for no arguments", () => {
    expect(cn()).toBe("");
  });

  it("merges object syntax from clsx", () => {
    expect(cn({ "font-bold": true, "text-red-500": false }, "mt-2")).toBe(
      "font-bold mt-2"
    );
  });

  it("merges array syntax from clsx", () => {
    expect(cn(["px-2", "py-1"], "mt-4")).toBe("px-2 py-1 mt-4");
  });
});

describe("formatBytes", () => {
  it("returns '0 B' for 0 bytes", () => {
    expect(formatBytes(0)).toBe("0 B");
  });

  it("formats bytes below 1 KB without decimals", () => {
    expect(formatBytes(1)).toBe("1 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1023)).toBe("1023 B");
  });

  it("formats exact 1 KB", () => {
    expect(formatBytes(1024)).toBe("1.0 KB");
  });

  it("formats kilobytes with one decimal", () => {
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(10240)).toBe("10.0 KB");
  });

  it("formats megabytes with one decimal", () => {
    expect(formatBytes(1048576)).toBe("1.0 MB");
    expect(formatBytes(1572864)).toBe("1.5 MB");
  });

  it("formats gigabytes with one decimal", () => {
    expect(formatBytes(1073741824)).toBe("1.0 GB");
  });

  it("formats large gigabyte values", () => {
    expect(formatBytes(10737418240)).toBe("10.0 GB");
  });

  it("rounds fractional kilobytes correctly", () => {
    // 1.95 KB = 1996.8 bytes -> 2000 -> 2000/1024 = 1.953125 -> "2.0 KB"
    expect(formatBytes(2000)).toBe("2.0 KB");
  });
});

describe("formatRelativeTime", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function fakeNow(isoString: string) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(isoString));
  }

  it("returns 'gerade eben' for less than 60 seconds ago", () => {
    fakeNow("2026-03-16T12:00:30Z");
    expect(formatRelativeTime(new Date("2026-03-16T12:00:00Z"))).toBe(
      "gerade eben"
    );
  });

  it("returns 'gerade eben' for 0 seconds ago", () => {
    fakeNow("2026-03-16T12:00:00Z");
    expect(formatRelativeTime(new Date("2026-03-16T12:00:00Z"))).toBe(
      "gerade eben"
    );
  });

  it("returns 'vor 1 Min.' for exactly 60 seconds ago", () => {
    fakeNow("2026-03-16T12:01:00Z");
    expect(formatRelativeTime(new Date("2026-03-16T12:00:00Z"))).toBe(
      "vor 1 Min."
    );
  });

  it("returns 'vor N Min.' for minutes in range 1-59", () => {
    fakeNow("2026-03-16T12:30:00Z");
    expect(formatRelativeTime(new Date("2026-03-16T12:00:00Z"))).toBe(
      "vor 30 Min."
    );
  });

  it("returns 'vor 59 Min.' for 59 minutes ago", () => {
    fakeNow("2026-03-16T12:59:00Z");
    expect(formatRelativeTime(new Date("2026-03-16T12:00:00Z"))).toBe(
      "vor 59 Min."
    );
  });

  it("returns 'vor 1 Std.' for exactly 60 minutes ago", () => {
    fakeNow("2026-03-16T13:00:00Z");
    expect(formatRelativeTime(new Date("2026-03-16T12:00:00Z"))).toBe(
      "vor 1 Std."
    );
  });

  it("returns 'vor N Std.' for hours in range 1-23", () => {
    fakeNow("2026-03-16T18:00:00Z");
    expect(formatRelativeTime(new Date("2026-03-16T12:00:00Z"))).toBe(
      "vor 6 Std."
    );
  });

  it("returns 'vor 1 Tag' for exactly 1 day ago (singular)", () => {
    fakeNow("2026-03-17T12:00:00Z");
    expect(formatRelativeTime(new Date("2026-03-16T12:00:00Z"))).toBe(
      "vor 1 Tag"
    );
  });

  it("returns 'vor N Tagen' for 2-6 days ago (plural)", () => {
    fakeNow("2026-03-19T12:00:00Z");
    expect(formatRelativeTime(new Date("2026-03-16T12:00:00Z"))).toBe(
      "vor 3 Tagen"
    );
  });

  it("returns 'vor 6 Tagen' for 6 days ago", () => {
    fakeNow("2026-03-22T12:00:00Z");
    expect(formatRelativeTime(new Date("2026-03-16T12:00:00Z"))).toBe(
      "vor 6 Tagen"
    );
  });

  it("returns formatted date for 7+ days ago", () => {
    fakeNow("2026-03-23T12:00:00Z");
    const result = formatRelativeTime(new Date("2026-03-16T12:00:00Z"));
    // de-DE date format: dd.mm.yyyy
    expect(result).toBe("16.03.2026");
  });

  it("returns formatted date for dates far in the past", () => {
    fakeNow("2026-03-16T12:00:00Z");
    const result = formatRelativeTime(new Date("2025-01-01T00:00:00Z"));
    expect(result).toBe("01.01.2025");
  });

  it("returns 'gerade eben' for future dates (negative diff)", () => {
    fakeNow("2026-03-16T12:00:00Z");
    // Date is in the future -> diff is negative -> seconds is negative -> < 60
    expect(formatRelativeTime(new Date("2026-03-16T13:00:00Z"))).toBe(
      "gerade eben"
    );
  });
});

describe("formatSubitemCount", () => {
  it("uses the singular for exactly one", () => {
    expect(formatSubitemCount(1)).toBe("1 Unterpunkt");
  });

  it("uses the plural for more than one", () => {
    expect(formatSubitemCount(3)).toBe("3 Unterpunkte");
  });

  it("uses the plural for zero", () => {
    expect(formatSubitemCount(0)).toBe("0 Unterpunkte");
  });
});
