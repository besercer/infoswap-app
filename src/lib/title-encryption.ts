// Relative import: scripts/encrypt-titles.ts runs this outside the Next.js build.
import { decrypt, encrypt } from "./encryption";
import { DECRYPTION_FAILED } from "./decryption-failed";

/**
 * Titles carry their own IV in the value (`enc:v1:<iv>:<ciphertext>`) instead of
 * sharing `contentIv`: a rename must not touch the content, and reusing an IV
 * would break AES-GCM.
 */
const PREFIX = "enc:v1:";
// Exact shape (12-byte IV, 16-byte tag), so a title a user typed is not mistaken for it.
const STORED_FORMAT = /^enc:v1:[A-Za-z0-9+/]{16}:[A-Za-z0-9+/]+={0,2}\.[A-Za-z0-9+/]{22}==$/;

export function isEncryptedTitle(stored: string | null | undefined): boolean {
  return STORED_FORMAT.test(stored ?? "");
}

export function encryptTitle<T extends string | null | undefined>(title: T, salt: string): T | string {
  if (!title) return title;
  const { encrypted, iv } = encrypt(title, salt);
  return `${PREFIX}${iv}:${encrypted}`;
}

/** Titles in any other format predate encryption and are returned unchanged. */
export function decryptTitle(stored: string | null, salt: string): string | null {
  if (stored === null || !isEncryptedTitle(stored)) return stored;
  const [iv, encrypted] = stored.slice(PREFIX.length).split(":");
  try {
    return decrypt(encrypted, iv, salt);
  } catch {
    return DECRYPTION_FAILED;
  }
}
