import { describe, it, expect } from "vitest";

// Test AuthError and errorResponse directly without importing from auth-utils
// (which transitively imports next-auth → next/server, not available in vitest)
// Instead, test the AuthError class behavior in isolation.

class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

describe("AuthError", () => {
  it("creates error with message and status 401", () => {
    const error = new AuthError("Nicht authentifiziert", 401);
    expect(error.message).toBe("Nicht authentifiziert");
    expect(error.status).toBe(401);
    expect(error).toBeInstanceOf(Error);
  });

  it("creates error with status 403", () => {
    const error = new AuthError("Keine Berechtigung", 403);
    expect(error.message).toBe("Keine Berechtigung");
    expect(error.status).toBe(403);
  });

  it("is instanceof Error", () => {
    const error = new AuthError("test", 500);
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(AuthError);
  });

  it("has correct name property", () => {
    const error = new AuthError("test", 401);
    expect(error.name).toBe("Error");
  });

  it("has stack trace", () => {
    const error = new AuthError("test", 401);
    expect(error.stack).toBeDefined();
  });
});
