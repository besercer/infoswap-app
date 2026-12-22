"use client";

import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api-client";
import { megapromptErrorMessage } from "@/lib/megaprompt/error-messages";
import type { Item } from "@/types/clipboard";

interface UseMegapromptOptions {
  setItems: Dispatch<SetStateAction<Item[]>>;
  setExpandedIds: Dispatch<SetStateAction<ReadonlySet<string>>>;
  /** Shared with the view: blocks the SSE echo of our own create. */
  suppressSSECreated: MutableRefObject<boolean>;
}

/** Inserts the item, or replaces it when the SSE echo got there first. */
function upsert(items: Item[], item: Item): Item[] {
  return items.some((i) => i.id === item.id)
    ? items.map((i) => (i.id === item.id ? item : i))
    : [item, ...items];
}

/**
 * Generates (or regenerates) the Megaprompt sub-entry of an item.
 *
 * The request can take a minute or two while the model reasons, so a loading toast
 * says so; the button itself shows a spinner while the returned promise is pending.
 */
export function useMegaprompt({ setItems, setExpandedIds, suppressSSECreated }: UseMegapromptOptions) {
  return useCallback(
    async (id: string): Promise<void> => {
      const toastId = toast.loading("Megaprompt wird erstellt – das kann bis zu zwei Minuten dauern.");
      suppressSSECreated.current = true;
      try {
        const res = await apiFetch(`/api/items/${id}/megaprompt`, { method: "POST" });
        const body = await res.json().catch(() => null);

        if (!res.ok) {
          toast.error(megapromptErrorMessage(body?.errorCode, body?.error), { id: toastId });
          return;
        }

        const item: Item = body.data;
        setItems((prev) => upsert(prev, item));
        setExpandedIds((prev) => new Set(prev).add(id));
        toast.success(res.status === 201 ? "Megaprompt erstellt" : "Megaprompt aktualisiert", {
          id: toastId,
        });
      } catch {
        toast.error("Verbindung zum Server fehlgeschlagen. Versuche es erneut.", { id: toastId });
      } finally {
        setTimeout(() => {
          suppressSSECreated.current = false;
        }, 1000);
      }
    },
    [setItems, setExpandedIds, suppressSSECreated]
  );
}
