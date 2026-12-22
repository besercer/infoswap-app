import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  updateMany: vi.fn(),
  findFirst: vi.fn(),
  findFirstOrThrow: vi.fn(),
  emit: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    user: { findUnique: vi.fn().mockResolvedValue({ encryptionSalt: "salt" }) },
    clipboardItem: mocks,
  },
}));
vi.mock("@/lib/auth-utils", async () => ({
  requireAuth: vi.fn().mockResolvedValue({ id: "user-1" }),
}));
vi.mock("@/lib/sse-events", () => ({ clipboardEvents: { emit: mocks.emit } }));

import { POST } from "./route";
import { PATCH } from "./[id]/route";

function request(body: unknown): NextRequest {
  return new Request("http://localhost/api/items", {
    method: "POST",
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

describe("item titles in the database", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ENCRYPTION_MASTER_KEY", "ab".repeat(32));
  });

  it("creates items with an encrypted title but answers in plain text", async () => {
    mocks.create.mockImplementation(async ({ data }) => ({ id: "item-1", ...data }));

    const res = await POST(request({ content: "text", title: "Geheimer Titel" }));

    expect(res.status).toBe(201);
    expect(mocks.create.mock.calls[0][0].data.title).toMatch(/^enc:v1:/);
    expect((await res.json()).data.title).toBe("Geheimer Titel");
  });

  it("renames items with an encrypted title but broadcasts plain text", async () => {
    mocks.findFirst.mockResolvedValue({ id: "item-1", type: "TEXT" });
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.findFirstOrThrow.mockImplementation(async () => ({
      id: "item-1",
      title: mocks.updateMany.mock.calls[0][0].data.title,
    }));

    const res = await PATCH(request({ title: "Neuer Titel" }), {
      params: Promise.resolve({ id: "item-1" }),
    });

    expect(res.status).toBe(200);
    expect(mocks.updateMany.mock.calls[0][0].data.title).toMatch(/^enc:v1:/);
    expect(mocks.emit.mock.calls[0][1].data.item.title).toBe("Neuer Titel");
  });
});
