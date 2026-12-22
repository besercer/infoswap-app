import { describe, it, expect } from "vitest";
import { safeCallbackUrl } from "./safe-callback-url";

describe("safeCallbackUrl", () => {
  it("keeps a same-origin path", () => {
    expect(safeCallbackUrl("/settings")).toBe("/settings");
    expect(safeCallbackUrl("/")).toBe("/");
  });

  it("keeps a path with a query string", () => {
    expect(safeCallbackUrl("/items?cursor=abc")).toBe("/items?cursor=abc");
  });

  it("falls back to / when nothing was given", () => {
    expect(safeCallbackUrl(null)).toBe("/");
    expect(safeCallbackUrl(undefined)).toBe("/");
    expect(safeCallbackUrl("")).toBe("/");
  });

  // The value comes out of the query string, so a crafted link controls it.
  it("rejects an absolute URL to another origin", () => {
    expect(safeCallbackUrl("https://evil.example.com")).toBe("/");
    expect(safeCallbackUrl("http://evil.example.com/x")).toBe("/");
  });

  it("rejects a protocol-relative URL", () => {
    expect(safeCallbackUrl("//evil.example.com")).toBe("/");
    expect(safeCallbackUrl("//evil.example.com/path")).toBe("/");
  });

  it("rejects the backslash variant browsers also treat as protocol-relative", () => {
    expect(safeCallbackUrl("/\\evil.example.com")).toBe("/");
  });

  it("rejects a scheme smuggled behind slashes", () => {
    expect(safeCallbackUrl("/javascript:alert(1)")).toBe("/");
    expect(safeCallbackUrl("///https://evil.example.com")).toBe("/");
  });

  it("rejects a bare relative path that is not rooted", () => {
    expect(safeCallbackUrl("settings")).toBe("/");
    expect(safeCallbackUrl("../admin")).toBe("/");
  });
});
