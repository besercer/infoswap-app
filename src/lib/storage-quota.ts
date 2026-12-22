/** Fallback when DEFAULT_STORAGE_QUOTA_MB is unset or unusable: 500 MB. */
export const FALLBACK_STORAGE_QUOTA_MB = 500;

const BYTES_PER_MB = 1024 * 1024;

/**
 * Reads a megabyte quota out of an environment string.
 *
 * Anything that is not a positive integer falls back rather than throwing: a
 * typo in an env file should not stop the app from starting, and a quota of 0
 * or a negative number would lock every user out of uploading.
 */
export function parseQuotaMb(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return FALLBACK_STORAGE_QUOTA_MB;

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    console.warn(
      `[config] DEFAULT_STORAGE_QUOTA_MB="${raw}" is not a positive integer, ` +
        `using ${FALLBACK_STORAGE_QUOTA_MB} MB`
    );
    return FALLBACK_STORAGE_QUOTA_MB;
  }
  return parsed;
}

/**
 * The quota new accounts start with, in bytes.
 *
 * `DEFAULT_STORAGE_QUOTA_MB` was documented in .env.example and wired through
 * docker-compose.yml but read by nothing — every account silently got the 500 MB
 * baked into the Prisma default, whatever the operator configured. Read at call
 * time rather than at module load so tests and scripts can set it.
 */
export function defaultStorageQuotaBytes(): number {
  return parseQuotaMb(process.env.DEFAULT_STORAGE_QUOTA_MB) * BYTES_PER_MB;
}
