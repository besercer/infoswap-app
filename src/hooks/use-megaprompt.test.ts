// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import type { Item } from "@/types/clipboard";

vi.mock("sonner", () => ({ toast: { loading: vi.fn(() => "t1"), success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api-client", () => ({ apiFetch: vi.fn() }));

import { toast } from "sonner";
import { apiFetch } from "@/lib/api-client";
import { useMegaprompt } from "./use-megaprompt";

function item(id: string, content: string): Item {
  return {
    id,
    parentId: "root",
    type: "TEXT",
    title: "Megaprompt",
    content,
    childCount: 0,
    isPinned: false,
    isMegaprompt: true,
    expiresAt: null,
    createdAt: "2026-10-21T10:00:00.000Z",
    updatedAt: "2026-10-21T10:00:00.000Z",
  };
}

function setup(initial: Item[] = []) {
  let items = initial;
  let expanded: ReadonlySet<string> = new Set();
  const setItems = vi.fn((update: Item[] | ((prev: Item[]) => Item[])) => {
    items = typeof update === "function" ? update(items) : update;
  });
  const setExpandedIds = vi.fn(
    (update: ReadonlySet<string> | ((prev: ReadonlySet<string>) => ReadonlySet<string>)) => {
      expanded = typeof update === "function" ? update(expanded) : update;
    }
  );
  const { result } = renderHook(() =>
    useMegaprompt({ setItems, setExpandedIds, suppressSSECreated: { current: false } })
  );
  return { generate: result.current, getItems: () => items, getExpanded: () => expanded };
}

function respond(status: number, body: unknown) {
  vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

describe("useMegaprompt", () => {
  beforeEach(() => vi.clearAllMocks());

  it("inserts a created Megaprompt and expands its card", async () => {
    respond(201, { data: item("mp", "neu") });
    const { generate, getItems, getExpanded } = setup();

    await act(() => generate("root"));

    expect(apiFetch).toHaveBeenCalledWith("/api/items/root/megaprompt", { method: "POST" });
    expect(getItems().map((i) => i.content)).toEqual(["neu"]);
    expect(getExpanded().has("root")).toBe(true);
    expect(toast.success).toHaveBeenCalledWith("Megaprompt erstellt", { id: "t1" });
  });

  it("replaces an existing Megaprompt instead of duplicating it", async () => {
    respond(200, { data: item("mp", "v2") });
    const { generate, getItems } = setup([item("mp", "v1")]);

    await act(() => generate("root"));

    expect(getItems().map((i) => i.content)).toEqual(["v2"]);
    expect(toast.success).toHaveBeenCalledWith("Megaprompt aktualisiert", { id: "t1" });
  });

  it("shows the mapped message on an error code and leaves the list alone", async () => {
    respond(504, { error: "x", errorCode: "LLM_TIMEOUT" });
    const { generate, getItems } = setup();

    await act(() => generate("root"));

    expect(getItems()).toEqual([]);
    expect(vi.mocked(toast.error).mock.calls[0][0]).toContain("nicht rechtzeitig");
  });

  it("reports a network failure", async () => {
    vi.mocked(apiFetch).mockRejectedValue(new TypeError("offline"));
    const { generate } = setup();

    await act(() => generate("root"));

    expect(vi.mocked(toast.error).mock.calls[0][0]).toContain("Verbindung zum Server");
  });
});
