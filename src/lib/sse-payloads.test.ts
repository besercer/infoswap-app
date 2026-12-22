import { describe, it, expect, vi, afterEach } from "vitest";
import {
  parseSSEPayload,
  itemCreatedPayloadSchema,
  itemUpdatedPayloadSchema,
  itemDeletedPayloadSchema,
} from "./sse-payloads";

afterEach(() => {
  vi.restoreAllMocks();
});

function silenceWarn() {
  return vi.spyOn(console, "warn").mockImplementation(() => {});
}

describe("parseSSEPayload", () => {
  it("returns the payload for a well-formed frame", () => {
    const raw = JSON.stringify({ itemId: "abc", item: { id: "abc", type: "TEXT" } });
    const result = parseSSEPayload(itemCreatedPayloadSchema, raw, "item_created");
    expect(result).toMatchObject({ itemId: "abc", item: { id: "abc" } });
  });

  it("drops a frame that is not valid JSON", () => {
    const warn = silenceWarn();
    // A truncated frame used to be cast straight into React state.
    expect(parseSSEPayload(itemCreatedPayloadSchema, '{"itemId": "abc"', "item_created")).toBeNull();
    expect(warn).toHaveBeenCalled();
  });

  it("drops a frame whose shape does not match", () => {
    silenceWarn();
    expect(parseSSEPayload(itemCreatedPayloadSchema, JSON.stringify({ nope: 1 }), "x")).toBeNull();
    expect(parseSSEPayload(itemCreatedPayloadSchema, JSON.stringify(null), "x")).toBeNull();
    expect(parseSSEPayload(itemCreatedPayloadSchema, JSON.stringify([1, 2]), "x")).toBeNull();
  });

  it("drops a frame with an empty id", () => {
    silenceWarn();
    const raw = JSON.stringify({ itemId: "", item: { id: "" } });
    expect(parseSSEPayload(itemCreatedPayloadSchema, raw, "x")).toBeNull();
  });
});

describe("itemUpdatedPayloadSchema", () => {
  it("accepts a partial item, since updates carry only changed fields", () => {
    const raw = JSON.stringify({ itemId: "abc", item: { id: "abc", isPinned: true } });
    expect(parseSSEPayload(itemUpdatedPayloadSchema, raw, "item_updated")).not.toBeNull();
  });

  it("keeps unknown fields instead of stripping them", () => {
    // The server sends a full DTO; stripping would silently drop content.
    const raw = JSON.stringify({ itemId: "abc", item: { id: "abc", content: "hello" } });
    const parsed = parseSSEPayload(itemUpdatedPayloadSchema, raw, "item_updated");
    expect((parsed?.item as Record<string, unknown>).content).toBe("hello");
  });
});

describe("itemDeletedPayloadSchema", () => {
  it("accepts a single id", () => {
    expect(parseSSEPayload(itemDeletedPayloadSchema, JSON.stringify({ itemId: "a" }), "d")).not.toBeNull();
  });

  it("accepts a batch of ids", () => {
    const raw = JSON.stringify({ itemIds: ["a", "b"] });
    expect(parseSSEPayload(itemDeletedPayloadSchema, raw, "d")).not.toBeNull();
  });

  it("rejects a frame carrying no ids at all", () => {
    silenceWarn();
    // Such a frame would apply nothing — better to log it than to no-op quietly.
    expect(parseSSEPayload(itemDeletedPayloadSchema, JSON.stringify({}), "d")).toBeNull();
    expect(parseSSEPayload(itemDeletedPayloadSchema, JSON.stringify({ itemIds: [] }), "d")).toBeNull();
  });
});
