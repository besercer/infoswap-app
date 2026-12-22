import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

function getMasterKey(): Buffer {
  const key = process.env.ENCRYPTION_MASTER_KEY;
  if (!key) {
    throw new Error("ENCRYPTION_MASTER_KEY is not set");
  }
  // Buffer.from(…, "hex") silently drops invalid input, so a placeholder value
  // would yield an empty key and encrypt without any secret.
  if (!/^[0-9a-f]{64}$/i.test(key)) {
    throw new Error("ENCRYPTION_MASTER_KEY must be 64 hex characters (openssl rand -hex 32)");
  }
  return Buffer.from(key, "hex");
}

function deriveUserKey(userSalt: string): Buffer {
  const masterKey = getMasterKey();
  return createHmac("sha256", masterKey).update(userSalt).digest();
}

export function encrypt(plaintext: string, userSalt: string): { encrypted: string; iv: string } {
  const key = deriveUserKey(userSalt);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });

  let encrypted = cipher.update(plaintext, "utf8", "base64");
  encrypted += cipher.final("base64");
  const authTag = cipher.getAuthTag();

  return {
    encrypted: encrypted + "." + authTag.toString("base64"),
    iv: iv.toString("base64"),
  };
}

export function decrypt(encryptedData: string, iv: string, userSalt: string): string {
  const key = deriveUserKey(userSalt);
  const [encrypted, authTagB64] = encryptedData.split(".");
  const authTag = Buffer.from(authTagB64, "base64");
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, "base64"), {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encrypted, "base64", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

export function generateSalt(): string {
  return randomBytes(32).toString("hex");
}

/**
 * On-disk layout of an encrypted file: `iv(12) || authTag(16) || ciphertext`.
 *
 * Three route handlers used to spell this out independently — upload, download
 * and thumbnail — each with its own `Buffer.from(process.env.ENCRYPTION_MASTER_KEY!, "hex")`,
 * which sidestepped the missing-key check in `getMasterKey()` and would have
 * derived a key from an empty buffer had the variable been unset.
 */
const FILE_HEADER_LENGTH = IV_LENGTH + AUTH_TAG_LENGTH;

/** Encrypts file bytes for storage. Returns the full blob to write to disk. */
export function encryptFile(plaintext: Buffer, userSalt: string): Buffer<ArrayBuffer> {
  const key = deriveUserKey(userSalt);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });

  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}

/**
 * Decrypts a blob produced by `encryptFile`.
 *
 * Throws if the authentication tag does not match — that is the point of GCM, and
 * why this returns a whole Buffer rather than a stream. Streaming would have to
 * emit plaintext to the client before the tag at the end could be checked, so a
 * tampered file would be partly delivered before anyone noticed. Uploads are
 * capped at MAX_FILE_SIZE_MB, so the buffer is bounded.
 */
export function decryptFile(blob: Buffer, userSalt: string): Buffer<ArrayBuffer> {
  if (blob.length < FILE_HEADER_LENGTH) {
    throw new Error("Encrypted file is truncated: shorter than its own header");
  }

  const key = deriveUserKey(userSalt);
  const iv = blob.subarray(0, IV_LENGTH);
  const authTag = blob.subarray(IV_LENGTH, FILE_HEADER_LENGTH);
  const ciphertext = blob.subarray(FILE_HEADER_LENGTH);

  const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}
