// Relative import: scripts/encrypt-titles.ts runs this outside the Next.js build.
import { decrypt, encrypt } from "./encryption";
import { DECRYPTION_FAILED } from "./decryption-failed";

/**
 * Titles carry their own IV in the value (`enc:v1:<iv>:<ciphertext>`) instead of
 * sharing `contentIv`: a rename must not touch the content, and reusing an IV
 * would break AES-GCM.
 */
const PREFIX = "enc:v1:";

export function isEncryptedTitle(stored: string | null | undefined): boolean {
  return stored?.startsWith(PREFIX) ?? false;
}

export function encryptTitle<T extends string | null | undefined>(title: T, salt: string): T | string {
  if (!title) return title;
  const { encrypted, iv } = encrypt(title, salt);
  return `${PREFIX}${iv}:${encrypted}`;
}

/** Titles without the prefix predate encryption and are returned unchanged. */
export function decryptTitle(stored: string | null, salt: string): string | null {
  if (stored === null || !isEncryptedTitle(stored)) return stored;
  const [iv, encrypted] = stored.slice(PREFIX.length).split(":");
  try {
    return decrypt(encrypted, iv, salt);
  } catch {
    return DECRYPTION_FAILED;
  }
}
