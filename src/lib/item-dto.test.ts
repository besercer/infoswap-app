import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock encryption so tests never need ENCRYPTION_MASTER_KEY and can force failures.
vi.mock("@/lib/encryption", () => ({
  decrypt: vi.fn(),
}));

import { decrypt } from "@/lib/encryption";
import {
  toItemDto,
  toExportItem,
  DECRYPTION_FAILED,
  type ItemRow,
} from "./item-dto";

const SALT = "test-salt";
const CREATED = new Date("2026-03-16T12:00:00Z");
const UPDATED = new Date("2026-03-16T12:30:00Z");

function makeRow(overrides: Partial<ItemRow> = {}): ItemRow {
  return {
    id: "item-1",
    parentId: null,
    type: "TEXT",
    title: null,
    encryptedContent: "cipher.tag",
    contentIv: "iv",
    fileName: null,
    fileSize: null,
    mimeType: null,
    isPinned: false,
    isMegaprompt: false,
    expiresAt: null,
    createdAt: CREATED,
    updatedAt: UPDATED,
    ...overrides,
  };
}

function makeFileRow(overrides: Partial<ItemRow> = {}): ItemRow {
  return makeRow({
    id: "file-1",
    type: "FILE",
    encryptedContent: null,
    fileName: "encrypted-name.tag",
    contentIv: "iv",
    fileSize: 204800,
    mimeType: "application/pdf",
    ...overrides,
  });
}

describe("toItemDto", () => {
  beforeEach(() => {
    vi.mocked(decrypt).mockReset();
  });

  it("returns exactly the TEXT key set", () => {
    vi.mocked(decrypt).mockReturnValue("Hello clipboard");

    const dto = toItemDto(makeRow({ title: "Notiz" }), SALT);

    expect(Object.keys(dto).sort()).toEqual([
      "childCount",
      "content",
      "createdAt",
      "expiresAt",
      "id",
      "isMegaprompt",
      "isPinned",
      "parentId",
      "title",
      "type",
      "updatedAt",
    ]);
    expect(dto).not.toHaveProperty("fileName");
    expect(dto).toMatchObject({
      id: "item-1",
      parentId: null,
      type: "TEXT",
      title: "Notiz",
      content: "Hello clipboard",
      childCount: 0,
      isPinned: false,
      expiresAt: null,
      createdAt: CREATED,
      updatedAt: UPDATED,
    });
  });

  it("returns exactly the FILE key set", () => {
    vi.mocked(decrypt).mockReturnValue("report.pdf");

    const dto = toItemDto(makeFileRow(), SALT);

    expect(Object.keys(dto).sort()).toEqual([
      "childCount",
      "createdAt",
      "expiresAt",
      "fileName",
      "fileSize",
      "id",
      "isMegaprompt",
      "isPinned",
      "mimeType",
      "parentId",
      "title",
      "type",
      "updatedAt",
    ]);
    expect(dto).not.toHaveProperty("content");
    expect(dto).toMatchObject({
      type: "FILE",
      fileName: "report.pdf",
      fileSize: 204800,
      mimeType: "application/pdf",
    });
  });

  it("includes title and expiresAt on FILE items", () => {
    // Regression: the upload response used to omit both, so an optimistically
    // inserted item had a different shape than the same item after a reload.
    vi.mocked(decrypt).mockReturnValue("archive.zip");
    const expires = new Date("2026-03-17T12:00:00Z");

    const dto = toItemDto(makeFileRow({ title: "Projekt", expiresAt: expires }), SALT);

    expect(dto).toMatchObject({ title: "Projekt", expiresAt: expires });
  });

  it("falls back to a placeholder when TEXT content cannot be decrypted", () => {
    vi.mocked(decrypt).mockImplementation(() => {
      throw new Error("bad auth tag");
    });

    const dto = toItemDto(makeRow(), SALT);

    expect(dto).toMatchObject({ content: DECRYPTION_FAILED });
  });

  it("falls back to a placeholder when a file name cannot be decrypted", () => {
    // Regression: the FILE branch had no try/catch, so a single corrupt row
    // made the entire list endpoint respond 500.
    vi.mocked(decrypt).mockImplementation(() => {
      throw new Error("bad auth tag");
    });

    expect(() => toItemDto(makeFileRow(), SALT)).not.toThrow();
    expect(toItemDto(makeFileRow(), SALT)).toMatchObject({ fileName: DECRYPTION_FAILED });
  });

  it("keeps fileName null when the row has none", () => {
    const dto = toItemDto(makeFileRow({ fileName: null }), SALT);

    expect(dto).toMatchObject({ fileName: null });
    expect(decrypt).not.toHaveBeenCalled();
  });

  it("uses the placeholder for a TEXT row with missing ciphertext", () => {
    const dto = toItemDto(makeRow({ encryptedContent: null, contentIv: null }), SALT);

    expect(dto).toMatchObject({ content: DECRYPTION_FAILED });
    expect(decrypt).not.toHaveBeenCalled();
  });

  it("passes the user salt through to decrypt", () => {
    vi.mocked(decrypt).mockReturnValue("plain");

    toItemDto(makeRow(), SALT);

    expect(decrypt).toHaveBeenCalledWith("cipher.tag", "iv", SALT);
  });

  it("passes parentId through for sub-entries", () => {
    vi.mocked(decrypt).mockReturnValue("plain");

    expect(toItemDto(makeRow({ parentId: "root-1" }), SALT)).toMatchObject({
      parentId: "root-1",
    });
  });

  it("reads childCount from the _count aggregate", () => {
    vi.mocked(decrypt).mockReturnValue("plain");

    expect(toItemDto(makeRow({ _count: { children: 3 } }), SALT)).toMatchObject({
      childCount: 3,
    });
  });

  it("defaults childCount to 0 when _count was not selected", () => {
    vi.mocked(decrypt).mockReturnValue("plain");

    expect(toItemDto(makeRow(), SALT)).toMatchObject({ childCount: 0 });
  });
});

describe("toExportItem", () => {
  beforeEach(() => {
    vi.mocked(decrypt).mockReset();
  });

  it("exports a TEXT item without isPinned", () => {
    vi.mocked(decrypt).mockReturnValue("Hello clipboard");

    const item = toExportItem(makeRow({ title: "Notiz" }), SALT);

    expect(Object.keys(item).sort()).toEqual([
      "content",
      "createdAt",
      "id",
      "parentId",
      "title",
      "type",
    ]);
    expect(item).toMatchObject({ type: "TEXT", title: "Notiz", content: "Hello clipboard" });
    expect(item).not.toHaveProperty("isPinned");
  });

  it("includes id and parentId so the hierarchy survives the export", () => {
    // Without the id, parentId would reference nothing and the structure would be
    // unrecoverable from the export file (GDPR Art. 20).
    vi.mocked(decrypt).mockReturnValue("Unterpunkt");

    const item = toExportItem(makeRow({ id: "kid-1", parentId: "root-1" }), SALT);

    expect(item).toMatchObject({ id: "kid-1", parentId: "root-1" });
  });

  it("exports a root item with parentId null", () => {
    vi.mocked(decrypt).mockReturnValue("Wurzel");

    expect(toExportItem(makeRow(), SALT)).toMatchObject({ id: "item-1", parentId: null });
  });

  it("exports a FILE item with the download note", () => {
    vi.mocked(decrypt).mockReturnValue("report.pdf");

    const item = toExportItem(makeFileRow(), SALT);

    expect(item).toMatchObject({
      type: "FILE",
      fileName: "report.pdf",
      fileSize: 204800,
      mimeType: "application/pdf",
    });
    expect(item).toHaveProperty("note");
  });

  it("does not throw when a file name cannot be decrypted", () => {
    vi.mocked(decrypt).mockImplementation(() => {
      throw new Error("bad auth tag");
    });

    expect(() => toExportItem(makeFileRow(), SALT)).not.toThrow();
  });
});
