/**
 * Session freshness for stateless JWT sessions.
 *
 * Sessions are JWTs, so there is no server-side record to revoke — a token keeps
 * asserting whatever was true when it was minted, for up to seven days. Instead
 * every token carries the `sessionsValidFrom` of its user as a claim. Bumping that
 * column (password change, role change) makes every token minted before the bump
 * fail this check on its very next request.
 *
 * Kept free of next-auth and Prisma imports on purpose: it is the one piece of the
 * mechanism worth unit-testing, and CI has no database. See ADR-007.
 */
export function isSessionCurrent(
  tokenValidFrom: number | undefined | null,
  rowValidFrom: Date
): boolean {
  if (typeof tokenValidFrom !== "number" || !Number.isFinite(tokenValidFrom)) {
    return false;
  }
  // Exact equality, not `>=`. The column only ever moves forward, so a token whose
  // claim sits ahead of the row was not issued against this row and is not trusted.
  return tokenValidFrom === rowValidFrom.getTime();
}
