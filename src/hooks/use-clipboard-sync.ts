"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  parseSSEPayload,
  itemCreatedPayloadSchema,
  itemUpdatedPayloadSchema,
  itemDeletedPayloadSchema,
} from "@/lib/sse-payloads";

export type SyncStatus = "connected" | "reconnecting" | "disconnected";

interface SSEEventData {
  itemId?: string;
  itemIds?: string[];
  item?: Record<string, unknown>;
}

interface UseClipboardSyncOptions {
  onItemCreated: (data: SSEEventData) => void;
  onItemUpdated: (data: SSEEventData) => void;
  onItemDeleted: (data: SSEEventData) => void;
}

export function useClipboardSync({
  onItemCreated,
  onItemUpdated,
  onItemDeleted,
}: UseClipboardSyncOptions) {
  const [status, setStatus] = useState<SyncStatus>("disconnected");
  const eventSourceRef = useRef<EventSource | null>(null);
  const callbacksRef = useRef({ onItemCreated, onItemUpdated, onItemDeleted });

  // Keep callbacks fresh without reconnecting
  callbacksRef.current = { onItemCreated, onItemUpdated, onItemDeleted };

  const connect = useCallback(() => {
    // Close existing connection
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    const es = new EventSource("/api/items/stream");
    eventSourceRef.current = es;

    es.addEventListener("connected", () => {
      setStatus("connected");
    });

    // Validated, not cast. A cast is a compile-time claim about runtime data:
    // a truncated or malformed frame used to flow straight into React state and
    // surface as a crash somewhere unrelated. parseSSEPayload drops bad frames
    // and says so in the console instead of failing silently.
    es.addEventListener("item_created", (e) => {
      const data = parseSSEPayload(itemCreatedPayloadSchema, e.data, "item_created");
      if (data) callbacksRef.current.onItemCreated(data);
    });

    es.addEventListener("item_updated", (e) => {
      const data = parseSSEPayload(itemUpdatedPayloadSchema, e.data, "item_updated");
      if (data) callbacksRef.current.onItemUpdated(data);
    });

    es.addEventListener("item_deleted", (e) => {
      const data = parseSSEPayload(itemDeletedPayloadSchema, e.data, "item_deleted");
      if (data) callbacksRef.current.onItemDeleted(data);
    });

    es.onerror = () => {
      setStatus("reconnecting");
      // EventSource auto-reconnects, but if it's CLOSED we need to re-create
      if (es.readyState === EventSource.CLOSED) {
        setStatus("disconnected");
      }
    };
  }, []);

  useEffect(() => {
    connect();

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      setStatus("disconnected");
    };
  }, [connect]);

  return { status };
}
