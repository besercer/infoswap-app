import { describe, it, expect } from "vitest";
import { isBrowserNavigation } from "./request-kind";

const h = (init: Record<string, string>) => new Headers(init);

describe("isBrowserNavigation", () => {
  it("recognises a top-level navigation", () => {
    expect(isBrowserNavigation(h({ "sec-fetch-mode": "navigate" }))).toBe(true);
  });

  it("recognises the PWA share sheet POST", () => {
    // What the OS share sheet sends to POST /api/share.
    expect(
      isBrowserNavigation(
        h({ "sec-fetch-mode": "navigate", accept: "text/html,application/xhtml+xml" })
      )
    ).toBe(true);
  });

  it("does not mistake fetch() for a navigation", () => {
    expect(isBrowserNavigation(h({ "sec-fetch-mode": "cors", accept: "*/*" }))).toBe(false);
    expect(isBrowserNavigation(h({ "sec-fetch-mode": "same-origin" }))).toBe(false);
  });

  it("does not mistake an explicit JSON request for a navigation", () => {
    expect(isBrowserNavigation(h({ accept: "application/json" }))).toBe(false);
  });

  it("falls back to Accept when Sec-Fetch-Mode is absent", () => {
    expect(isBrowserNavigation(h({ accept: "text/html,*/*;q=0.8" }))).toBe(true);
  });

  it("treats a request with no hints at all as programmatic", () => {
    // Safer default: an API caller gets JSON rather than an HTML login page.
    expect(isBrowserNavigation(h({}))).toBe(false);
  });
});
