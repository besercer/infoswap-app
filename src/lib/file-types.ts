/**
 * File type validation for uploads.
 *
 * Security: MIME normalization + extension-based fallback + allowlist.
 * Handles browser quirks where MIME types vary across OS/browser combinations.
 */

/** Browser MIME quirks → canonical MIME */
const MIME_ALIASES: Record<string, string> = {
  // ZIP variants (Windows/Edge)
  "application/x-zip-compressed": "application/zip",
  "application/x-zip": "application/zip",
  // Office legacy aliases
  "application/x-msexcel": "application/vnd.ms-excel",
  "application/x-mspowerpoint": "application/vnd.ms-powerpoint",
  // Markdown
  "text/x-markdown": "text/markdown",
};

/** Extension → MIME fallback (when browser reports application/octet-stream or empty) */
const EXTENSION_MIME_MAP: Record<string, string> = {
  // Images
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  // Documents
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".md": "text/markdown",
  ".markdown": "text/markdown",
  // Microsoft Office
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  // Archives
  ".zip": "application/zip",
  // Video
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

/** Default allowed MIME types (used when ALLOWED_MIME_TYPES env var is not set) */
export const DEFAULT_ALLOWED_MIME_TYPES = [
  // Images
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  // Documents
  "application/pdf",
  "text/plain",
  "text/csv",
  "text/markdown",
  // Microsoft Office
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  // Archives
  "application/zip",
  // Video
  "video/mp4",
  "video/webm",
];

/** Parse ALLOWED_MIME_TYPES env var (with trim + filter) or return defaults */
export function getAllowedMimeTypes(): string[] {
  const env = process.env.ALLOWED_MIME_TYPES;
  if (!env) return DEFAULT_ALLOWED_MIME_TYPES;
  return env
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

/**
 * Resolve the canonical MIME type for a file.
 *
 * 1. Normalize browser-reported MIME (handle aliases like x-zip-compressed)
 * 2. If browser reported empty or generic type → infer from file extension
 * 3. Return normalized MIME type
 */
export function resolveMimeType(filename: string, browserMime: string): string {
  const trimmed = browserMime.trim().toLowerCase();
  const normalized = MIME_ALIASES[trimmed] ?? trimmed;

  // If browser couldn't determine type, try extension-based detection
  if (!normalized || normalized === "application/octet-stream") {
    const dot = filename.lastIndexOf(".");
    if (dot !== -1) {
      const ext = filename.slice(dot).toLowerCase();
      return EXTENSION_MIME_MAP[ext] ?? normalized;
    }
  }

  return normalized;
}
