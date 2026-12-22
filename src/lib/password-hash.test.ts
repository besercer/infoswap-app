import { describe, it, expect } from "vitest";
import { compare } from "bcryptjs";
import {
  BCRYPT_COST,
  DUMMY_PASSWORD_HASH,
  bcryptCostOf,
  hashPassword,
} from "./password-hash";

describe("bcryptCostOf", () => {
  it("reads the cost factor out of a hash", () => {
    expect(bcryptCostOf("$2a$12$Gh4VcvrwW1a1qfSxQoswXO1MbCR8HRX0AZ.m1Fp6MVkFaaaP7E55.")).toBe(12);
    expect(bcryptCostOf("$2b$04$abcdefghijklmnopqrstuv")).toBe(4);
  });

  it("returns null for something that is not a bcrypt hash", () => {
    expect(bcryptCostOf("not-a-hash")).toBeNull();
    expect(bcryptCostOf("")).toBeNull();
  });
});

describe("DUMMY_PASSWORD_HASH", () => {
  // The whole point of the dummy is that it costs the same as a real one. If the
  // project ever raises BCRYPT_COST without regenerating the dummy, the unknown-
  // address path gets cheap again and logins become enumerable by timing.
  it("uses the same cost factor as the passwords we store", () => {
    expect(bcryptCostOf(DUMMY_PASSWORD_HASH)).toBe(BCRYPT_COST);
  });

  it("is a well-formed hash that never matches", async () => {
    expect(await compare("admin123", DUMMY_PASSWORD_HASH)).toBe(false);
    expect(await compare("", DUMMY_PASSWORD_HASH)).toBe(false);
  });
});

describe("hashPassword", () => {
  it("hashes at the project cost factor and verifies", async () => {
    const hashed = await hashPassword("correct horse battery staple");
    expect(bcryptCostOf(hashed)).toBe(BCRYPT_COST);
    expect(await compare("correct horse battery staple", hashed)).toBe(true);
    expect(await compare("wrong", hashed)).toBe(false);
  });
});
