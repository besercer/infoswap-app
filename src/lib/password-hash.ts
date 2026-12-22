import { hash } from "bcryptjs";

/**
 * bcrypt cost factor for every password this app stores.
 *
 * Central because the dummy hash below has to match it: if registration moved to
 * a different factor and the dummy did not, the "unknown address" path would take
 * a visibly different amount of time again and re-open the enumeration channel.
 */
export const BCRYPT_COST = 12;

/**
 * A real bcrypt hash, at BCRYPT_COST, of a random string nobody holds.
 *
 * The login flow compares against this when the e-mail address is unknown, so an
 * unknown address costs the same as a genuine wrong-password attempt. Not a
 * secret — its only job is to be a well-formed hash that never matches. See
 * ADR-008.
 */
export const DUMMY_PASSWORD_HASH =
  "$2a$12$Gh4VcvrwW1a1qfSxQoswXO1MbCR8HRX0AZ.m1Fp6MVkFaaaP7E55.";

/** Hashes a plaintext password at the project-wide cost factor. */
export function hashPassword(plaintext: string): Promise<string> {
  return hash(plaintext, BCRYPT_COST);
}

/** The cost factor embedded in a bcrypt hash string, or null if unparseable. */
export function bcryptCostOf(hashString: string): number | null {
  const match = /^\$2[aby]\$(\d{2})\$/.exec(hashString);
  return match ? parseInt(match[1], 10) : null;
}
