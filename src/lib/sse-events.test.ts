import { describe, it, expect, vi } from "vitest";
import { clipboardEvents, SSEEvent } from "./sse-events";

describe("ClipboardEventBus", () => {
  it("delivers events to subscribed listeners", () => {
    const listener = vi.fn();
    const userId = "user-1";

    clipboardEvents.subscribe(userId, listener);
    clipboardEvents.emit(userId, {
      type: "item_created",
      data: { itemId: "abc", item: { id: "abc", type: "TEXT" } },
    });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({
      type: "item_created",
      data: { itemId: "abc", item: { id: "abc", type: "TEXT" } },
    });

    clipboardEvents.unsubscribe(userId, listener);
  });

  it("does not deliver events to other users", () => {
    const listener1 = vi.fn();
    const listener2 = vi.fn();

    clipboardEvents.subscribe("user-a", listener1);
    clipboardEvents.subscribe("user-b", listener2);

    clipboardEvents.emit("user-a", {
      type: "item_deleted",
      data: { itemId: "xyz" },
    });

    expect(listener1).toHaveBeenCalledTimes(1);
    expect(listener2).not.toHaveBeenCalled();

    clipboardEvents.unsubscribe("user-a", listener1);
    clipboardEvents.unsubscribe("user-b", listener2);
  });

  it("stops delivering after unsubscribe", () => {
    const listener = vi.fn();
    const userId = "user-unsub";

    clipboardEvents.subscribe(userId, listener);
    clipboardEvents.emit(userId, {
      type: "item_created",
      data: { itemId: "1" },
    });
    expect(listener).toHaveBeenCalledTimes(1);

    clipboardEvents.unsubscribe(userId, listener);
    clipboardEvents.emit(userId, {
      type: "item_created",
      data: { itemId: "2" },
    });
    expect(listener).toHaveBeenCalledTimes(1); // still 1, not 2
  });

  it("supports multiple listeners per user", () => {
    const listener1 = vi.fn();
    const listener2 = vi.fn();
    const userId = "user-multi";

    clipboardEvents.subscribe(userId, listener1);
    clipboardEvents.subscribe(userId, listener2);

    const event: SSEEvent = {
      type: "item_updated",
      data: { itemId: "abc", item: { id: "abc", isPinned: true } },
    };
    clipboardEvents.emit(userId, event);

    expect(listener1).toHaveBeenCalledWith(event);
    expect(listener2).toHaveBeenCalledWith(event);

    clipboardEvents.unsubscribe(userId, listener1);
    clipboardEvents.unsubscribe(userId, listener2);
  });

  it("handles all event types", () => {
    const listener = vi.fn();
    const userId = "user-types";

    clipboardEvents.subscribe(userId, listener);

    clipboardEvents.emit(userId, { type: "item_created", data: { itemId: "1" } });
    clipboardEvents.emit(userId, { type: "item_updated", data: { itemId: "2" } });
    clipboardEvents.emit(userId, { type: "item_deleted", data: { itemId: "3" } });

    expect(listener).toHaveBeenCalledTimes(3);
    expect(listener.mock.calls[0][0].type).toBe("item_created");
    expect(listener.mock.calls[1][0].type).toBe("item_updated");
    expect(listener.mock.calls[2][0].type).toBe("item_deleted");

    clipboardEvents.unsubscribe(userId, listener);
  });
});
