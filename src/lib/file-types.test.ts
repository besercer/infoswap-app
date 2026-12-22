import { describe, it, expect, vi, beforeEach } from "vitest";

// Reset module between tests to pick up env var changes
beforeEach(() => {
  vi.unstubAllEnvs();
});

describe("file-types", () => {
  describe("resolveMimeType", () => {
    it("passes through standard MIME types unchanged", async () => {
      const { resolveMimeType } = await import("./file-types");
      expect(resolveMimeType("photo.jpg", "image/jpeg")).toBe("image/jpeg");
      expect(resolveMimeType("doc.pdf", "application/pdf")).toBe("application/pdf");
      expect(resolveMimeType("data.zip", "application/zip")).toBe("application/zip");
    });

    it("normalizes Windows ZIP MIME type", async () => {
      const { resolveMimeType } = await import("./file-types");
      expect(resolveMimeType("archive.zip", "application/x-zip-compressed")).toBe(
        "application/zip"
      );
      expect(resolveMimeType("archive.zip", "application/x-zip")).toBe("application/zip");
    });

    it("normalizes legacy Office MIME types", async () => {
      const { resolveMimeType } = await import("./file-types");
      expect(resolveMimeType("data.xls", "application/x-msexcel")).toBe(
        "application/vnd.ms-excel"
      );
      expect(resolveMimeType("slides.ppt", "application/x-mspowerpoint")).toBe(
        "application/vnd.ms-powerpoint"
      );
    });

    it("normalizes markdown variants", async () => {
      const { resolveMimeType } = await import("./file-types");
      expect(resolveMimeType("readme.md", "text/x-markdown")).toBe("text/markdown");
    });

    it("falls back to extension when MIME is application/octet-stream", async () => {
      const { resolveMimeType } = await import("./file-types");
      expect(resolveMimeType("report.pdf", "application/octet-stream")).toBe("application/pdf");
      expect(resolveMimeType("data.xlsx", "application/octet-stream")).toBe(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      expect(resolveMimeType("archive.zip", "application/octet-stream")).toBe("application/zip");
      expect(resolveMimeType("doc.docx", "application/octet-stream")).toBe(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
    });

    it("falls back to extension when MIME is empty", async () => {
      const { resolveMimeType } = await import("./file-types");
      expect(resolveMimeType("photo.png", "")).toBe("image/png");
      expect(resolveMimeType("video.mp4", "")).toBe("video/mp4");
    });

    it("returns octet-stream for unknown extensions with generic MIME", async () => {
      const { resolveMimeType } = await import("./file-types");
      expect(resolveMimeType("data.xyz", "application/octet-stream")).toBe(
        "application/octet-stream"
      );
    });

    it("returns octet-stream for files without extension and generic MIME", async () => {
      const { resolveMimeType } = await import("./file-types");
      expect(resolveMimeType("Makefile", "application/octet-stream")).toBe(
        "application/octet-stream"
      );
    });

    it("handles whitespace in MIME type", async () => {
      const { resolveMimeType } = await import("./file-types");
      expect(resolveMimeType("doc.pdf", "  application/pdf  ")).toBe("application/pdf");
    });

    it("handles case-insensitive MIME types", async () => {
      const { resolveMimeType } = await import("./file-types");
      expect(resolveMimeType("archive.zip", "Application/X-Zip-Compressed")).toBe(
        "application/zip"
      );
    });
  });

  describe("getAllowedMimeTypes", () => {
    it("returns defaults when env var is not set", async () => {
      vi.stubEnv("ALLOWED_MIME_TYPES", "");
      // Re-import to pick up new env
      const mod = await import("./file-types");
      const types = mod.getAllowedMimeTypes();
      expect(types).toContain("application/pdf");
      expect(types).toContain("application/zip");
      expect(types).toContain(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      expect(types).toContain("application/vnd.ms-excel");
      expect(types).toContain("image/jpeg");
    });

    it("parses env var with trimming", async () => {
      vi.stubEnv("ALLOWED_MIME_TYPES", " image/png , application/pdf , application/zip ");
      const { getAllowedMimeTypes } = await import("./file-types");
      const types = getAllowedMimeTypes();
      expect(types).toEqual(["image/png", "application/pdf", "application/zip"]);
    });

    it("filters empty entries from env var", async () => {
      vi.stubEnv("ALLOWED_MIME_TYPES", "image/png,,application/pdf,");
      const { getAllowedMimeTypes } = await import("./file-types");
      const types = getAllowedMimeTypes();
      expect(types).toEqual(["image/png", "application/pdf"]);
    });
  });

  describe("DEFAULT_ALLOWED_MIME_TYPES", () => {
    it("includes all critical document types", async () => {
      const { DEFAULT_ALLOWED_MIME_TYPES } = await import("./file-types");
      // PDF
      expect(DEFAULT_ALLOWED_MIME_TYPES).toContain("application/pdf");
      // ZIP
      expect(DEFAULT_ALLOWED_MIME_TYPES).toContain("application/zip");
      // Excel
      expect(DEFAULT_ALLOWED_MIME_TYPES).toContain("application/vnd.ms-excel");
      expect(DEFAULT_ALLOWED_MIME_TYPES).toContain(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      // Word
      expect(DEFAULT_ALLOWED_MIME_TYPES).toContain("application/msword");
      expect(DEFAULT_ALLOWED_MIME_TYPES).toContain(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      // PowerPoint
      expect(DEFAULT_ALLOWED_MIME_TYPES).toContain("application/vnd.ms-powerpoint");
      expect(DEFAULT_ALLOWED_MIME_TYPES).toContain(
        "application/vnd.openxmlformats-officedocument.presentationml.presentation"
      );
    });

    it("does not include executable or script types", async () => {
      const { DEFAULT_ALLOWED_MIME_TYPES } = await import("./file-types");
      expect(DEFAULT_ALLOWED_MIME_TYPES).not.toContain("application/x-executable");
      expect(DEFAULT_ALLOWED_MIME_TYPES).not.toContain("application/x-msdownload");
      expect(DEFAULT_ALLOWED_MIME_TYPES).not.toContain("text/javascript");
      expect(DEFAULT_ALLOWED_MIME_TYPES).not.toContain("text/html");
    });
  });
});
