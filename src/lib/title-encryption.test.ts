import { beforeAll, describe, expect, it, vi } from "vitest";
import { decryptTitle, encryptTitle, isEncryptedTitle } from "./title-encryption";

const SALT = "user-salt";

describe("title encryption", () => {
  beforeAll(() => {
    vi.stubEnv("ENCRYPTION_MASTER_KEY", "ab".repeat(32));
  });

  it("stores no readable title and restores it", () => {
    const stored = encryptTitle("Kündigung Fitnessstudio", SALT);
    expect(stored).not.toContain("Kündigung");
    expect(isEncryptedTitle(stored)).toBe(true);
    expect(decryptTitle(stored, SALT)).toBe("Kündigung Fitnessstudio");
  });

  it("keeps missing titles as they are", () => {
    expect(encryptTitle(null, SALT)).toBeNull();
    expect(encryptTitle(undefined, SALT)).toBeUndefined();
    expect(decryptTitle(null, SALT)).toBeNull();
  });

  it("still reads titles stored before encryption was introduced", () => {
    expect(decryptTitle("Alter Titel", SALT)).toBe("Alter Titel");
  });

  it("encrypts a title that looks like the storage format", () => {
    const stored = encryptTitle("enc:v1:abc", SALT);
    expect(decryptTitle(stored, SALT)).toBe("enc:v1:abc");
  });

  it("reads an old plain title that starts with the prefix", () => {
    expect(isEncryptedTitle("enc:v1:abc")).toBe(false);
    expect(decryptTitle("enc:v1:abc", SALT)).toBe("enc:v1:abc");
  });

  it("shows a placeholder instead of throwing when decryption fails", () => {
    expect(decryptTitle(encryptTitle("x", SALT) ?? null, "other-salt")).toBe(
      "[Entschlüsselung fehlgeschlagen]"
    );
  });
});
