import { randomBytes } from "crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { encrypt, decrypt, generateSalt, encryptFile, decryptFile } from "./encryption";

const TEST_MASTER_KEY = randomBytes(32).toString("hex");

beforeAll(() => {
  process.env.ENCRYPTION_MASTER_KEY = TEST_MASTER_KEY;
});

afterAll(() => {
  delete process.env.ENCRYPTION_MASTER_KEY;
});

describe("encrypt / decrypt roundtrip", () => {
  it("decrypts back to the original plaintext", () => {
    const salt = generateSalt();
    const plaintext = "Hello, World!";

    const { encrypted, iv } = encrypt(plaintext, salt);
    const result = decrypt(encrypted, iv, salt);

    expect(result).toBe(plaintext);
  });

  it("handles empty string", () => {
    const salt = generateSalt();
    const plaintext = "";

    const { encrypted, iv } = encrypt(plaintext, salt);
    const result = decrypt(encrypted, iv, salt);

    expect(result).toBe(plaintext);
  });

  it("handles unicode and emoji characters", () => {
    const salt = generateSalt();
    const plaintext = "Umlaute: ae oe ue ss -- Kanji: \u6f22\u5b57 -- Emoji: \ud83d\udd12\ud83d\udee1\ufe0f";

    const { encrypted, iv } = encrypt(plaintext, salt);
    const result = decrypt(encrypted, iv, salt);

    expect(result).toBe(plaintext);
  });

  it("handles long plaintext", () => {
    const salt = generateSalt();
    const plaintext = "A".repeat(100_000);

    const { encrypted, iv } = encrypt(plaintext, salt);
    const result = decrypt(encrypted, iv, salt);

    expect(result).toBe(plaintext);
  });

  it("handles plaintext with newlines and special characters", () => {
    const salt = generateSalt();
    const plaintext = "line1\nline2\ttab\r\nwindows\0null";

    const { encrypted, iv } = encrypt(plaintext, salt);
    const result = decrypt(encrypted, iv, salt);

    expect(result).toBe(plaintext);
  });
});

describe("encrypt output format", () => {
  it("returns base64-encoded iv", () => {
    const salt = generateSalt();
    const { iv } = encrypt("test", salt);

    expect(() => Buffer.from(iv, "base64")).not.toThrow();
    // 12 bytes IV -> 16 chars base64
    expect(Buffer.from(iv, "base64").length).toBe(12);
  });

  it("returns encrypted data with auth tag separated by dot", () => {
    const salt = generateSalt();
    const { encrypted } = encrypt("test", salt);

    const parts = encrypted.split(".");
    expect(parts).toHaveLength(2);

    // Both parts must be valid base64
    expect(() => Buffer.from(parts[0], "base64")).not.toThrow();
    expect(() => Buffer.from(parts[1], "base64")).not.toThrow();

    // Auth tag is 16 bytes
    expect(Buffer.from(parts[1], "base64").length).toBe(16);
  });
});

describe("different salts produce different ciphertext", () => {
  it("same plaintext with different salts yields different encrypted output", () => {
    const saltA = generateSalt();
    const saltB = generateSalt();
    const plaintext = "identical plaintext";

    const resultA = encrypt(plaintext, saltA);
    const resultB = encrypt(plaintext, saltB);

    expect(resultA.encrypted).not.toBe(resultB.encrypted);
  });

  it("same plaintext and salt still yields different ciphertext due to random IV", () => {
    const salt = generateSalt();
    const plaintext = "identical plaintext";

    const resultA = encrypt(plaintext, salt);
    const resultB = encrypt(plaintext, salt);

    // IVs must differ (random)
    expect(resultA.iv).not.toBe(resultB.iv);
    // Ciphertext must differ because IV differs
    expect(resultA.encrypted).not.toBe(resultB.encrypted);
  });

  it("decryption with the wrong salt fails", () => {
    const saltA = generateSalt();
    const saltB = generateSalt();
    const plaintext = "secret data";

    const { encrypted, iv } = encrypt(plaintext, saltA);

    expect(() => decrypt(encrypted, iv, saltB)).toThrow();
  });
});

describe("tampering detection (AES-256-GCM auth tag)", () => {
  it("detects tampered ciphertext", () => {
    const salt = generateSalt();
    const { encrypted, iv } = encrypt("sensitive", salt);

    const [cipherB64, authTagB64] = encrypted.split(".");
    const cipherBuf = Buffer.from(cipherB64, "base64");
    // Flip one bit in the ciphertext
    cipherBuf[0] ^= 0x01;
    const tamperedEncrypted = cipherBuf.toString("base64") + "." + authTagB64;

    expect(() => decrypt(tamperedEncrypted, iv, salt)).toThrow();
  });

  it("detects tampered auth tag", () => {
    const salt = generateSalt();
    const { encrypted, iv } = encrypt("sensitive", salt);

    const [cipherB64, authTagB64] = encrypted.split(".");
    const authTagBuf = Buffer.from(authTagB64, "base64");
    // Flip one bit in the auth tag
    authTagBuf[0] ^= 0x01;
    const tamperedEncrypted = cipherB64 + "." + authTagBuf.toString("base64");

    expect(() => decrypt(tamperedEncrypted, iv, salt)).toThrow();
  });

  it("detects tampered IV", () => {
    const salt = generateSalt();
    const { encrypted, iv } = encrypt("sensitive", salt);

    const ivBuf = Buffer.from(iv, "base64");
    // Flip one bit in the IV
    ivBuf[0] ^= 0x01;
    const tamperedIv = ivBuf.toString("base64");

    expect(() => decrypt(encrypted, tamperedIv, salt)).toThrow();
  });
});

describe("generateSalt", () => {
  it("returns a 64-character hex string (32 bytes)", () => {
    const salt = generateSalt();

    expect(salt).toMatch(/^[0-9a-f]{64}$/);
  });

  it("produces unique salts on successive calls", () => {
    const salts = new Set(Array.from({ length: 100 }, () => generateSalt()));

    expect(salts.size).toBe(100);
  });
});

describe("missing ENCRYPTION_MASTER_KEY", () => {
  it("throws when ENCRYPTION_MASTER_KEY is not set", () => {
    const saved = process.env.ENCRYPTION_MASTER_KEY;
    delete process.env.ENCRYPTION_MASTER_KEY;

    try {
      expect(() => encrypt("test", "salt")).toThrow("ENCRYPTION_MASTER_KEY is not set");
      expect(() => decrypt("data.tag", "iv", "salt")).toThrow("ENCRYPTION_MASTER_KEY is not set");
    } finally {
      process.env.ENCRYPTION_MASTER_KEY = saved;
    }
  });
});

describe("encryptFile / decryptFile", () => {
  const salt = "a".repeat(64);

  it("round-trips binary content", () => {
    const plaintext = Buffer.from([0x00, 0xff, 0x10, 0x7f, 0x80, 0x00, 0x42]);
    const blob = encryptFile(plaintext, salt);
    expect(decryptFile(blob, salt).equals(plaintext)).toBe(true);
  });

  it("round-trips an empty file", () => {
    const blob = encryptFile(Buffer.alloc(0), salt);
    expect(decryptFile(blob, salt).length).toBe(0);
  });

  it("round-trips content larger than one cipher block", () => {
    const plaintext = randomBytes(64 * 1024);
    expect(decryptFile(encryptFile(plaintext, salt), salt).equals(plaintext)).toBe(true);
  });

  it("writes the iv(12) || authTag(16) || ciphertext layout the routes expect", () => {
    const plaintext = Buffer.from("hello");
    const blob = encryptFile(plaintext, salt);
    // GCM ciphertext is the same length as the plaintext, so the blob is exactly
    // 28 bytes of header plus the content.
    expect(blob.length).toBe(12 + 16 + plaintext.length);
  });

  it("produces a different blob each time (random iv)", () => {
    const plaintext = Buffer.from("same input");
    const a = encryptFile(plaintext, salt);
    const b = encryptFile(plaintext, salt);
    expect(a.equals(b)).toBe(false);
    expect(decryptFile(a, salt).equals(decryptFile(b, salt))).toBe(true);
  });

  it("rejects a tampered auth tag", () => {
    const blob = encryptFile(Buffer.from("sensitive"), salt);
    const tampered = Buffer.from(blob);
    tampered[12] ^= 0xff; // first byte of the authTag
    expect(() => decryptFile(tampered, salt)).toThrow();
  });

  it("rejects tampered ciphertext", () => {
    const blob = encryptFile(Buffer.from("sensitive"), salt);
    const tampered = Buffer.from(blob);
    tampered[tampered.length - 1] ^= 0xff;
    expect(() => decryptFile(tampered, salt)).toThrow();
  });

  it("rejects a tampered iv", () => {
    const blob = encryptFile(Buffer.from("sensitive"), salt);
    const tampered = Buffer.from(blob);
    tampered[0] ^= 0xff;
    expect(() => decryptFile(tampered, salt)).toThrow();
  });

  it("rejects a blob shorter than its own header", () => {
    expect(() => decryptFile(Buffer.alloc(10), salt)).toThrow(/truncated/i);
  });

  it("does not decrypt with another user's salt", () => {
    const blob = encryptFile(Buffer.from("private"), salt);
    expect(() => decryptFile(blob, "b".repeat(64))).toThrow();
  });
});

describe("malformed ENCRYPTION_MASTER_KEY", () => {
  it.each(["generate-with-openssl-rand-hex-32", "abcd", "z".repeat(64)])("rejects %s", (key) => {
    const saved = process.env.ENCRYPTION_MASTER_KEY;
    process.env.ENCRYPTION_MASTER_KEY = key;
    try {
      expect(() => encrypt("test", "salt")).toThrow("must be 64 hex characters");
    } finally {
      process.env.ENCRYPTION_MASTER_KEY = saved;
    }
  });
});
