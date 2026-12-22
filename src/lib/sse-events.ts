import { EventEmitter } from "events";

export type SSEEventType = "item_created" | "item_updated" | "item_deleted";

export interface SSEEvent {
  type: SSEEventType;
  data: Record<string, unknown>;
}

type SSEListener = (event: SSEEvent) => void;

class ClipboardEventBus {
  private emitter = new EventEmitter();

  constructor() {
    // Allow many concurrent SSE connections per user
    this.emitter.setMaxListeners(200);
  }

  emit(userId: string, event: SSEEvent): void {
    this.emitter.emit(`user:${userId}`, event);
  }

  subscribe(userId: string, listener: SSEListener): void {
    this.emitter.on(`user:${userId}`, listener);
  }

  unsubscribe(userId: string, listener: SSEListener): void {
    this.emitter.off(`user:${userId}`, listener);
  }
}

// Singleton — shared across all route handlers in the same process
export const clipboardEvents = new ClipboardEventBus();
