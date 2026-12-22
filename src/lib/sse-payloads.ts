import { z } from "zod";

/**
 * Schemas for the payloads that arrive over the SSE stream.
 *
 * The hook used to `JSON.parse` and cast straight to an interface — a cast is a
 * compile-time claim about runtime data, so a malformed or half-written frame
 * flowed into React state and only failed later, somewhere unrelated. Validating
 * at the boundary is what this module is for, and it is the
 * same discipline the API routes already apply to request bodies.
 *
 * Deliberately permissive about the item body: the server sends a full item DTO,
 * but the client merges partial updates (`item_updated` carries only the changed
 * fields). Only the parts the reducers actually index on are pinned down.
 */

/** The item shape carried by `item_created` — enough to render a row. */
const sseItemSchema = z
  .object({
    id: z.string().min(1),
    parentId: z.string().nullable().optional(),
    type: z.enum(["TEXT", "FILE"]).optional(),
    title: z.string().nullable().optional(),
    isPinned: z.boolean().optional(),
    childCount: z.number().int().nonnegative().optional(),
  })
  .passthrough();

export const itemCreatedPayloadSchema = z.object({
  itemId: z.string().min(1),
  item: sseItemSchema,
});

export const itemUpdatedPayloadSchema = z.object({
  itemId: z.string().min(1),
  item: sseItemSchema,
});

/**
 * Deletions arrive either as a single id or as a batch, never both and never
 * neither — a frame with no ids at all would silently do nothing.
 */
export const itemDeletedPayloadSchema = z
  .object({
    itemId: z.string().min(1).optional(),
    itemIds: z.array(z.string().min(1)).optional(),
  })
  .refine(
    (value) => Boolean(value.itemId) || (value.itemIds?.length ?? 0) > 0,
    { message: "Weder itemId noch itemIds angegeben" }
  );

export type ItemCreatedPayload = z.infer<typeof itemCreatedPayloadSchema>;
export type ItemUpdatedPayload = z.infer<typeof itemUpdatedPayloadSchema>;
export type ItemDeletedPayload = z.infer<typeof itemDeletedPayloadSchema>;

/**
 * Parses a raw SSE `data` string against a schema.
 *
 * Returns null on malformed JSON or a payload that does not match, so the caller
 * can drop the frame. Logs rather than swallowing: a stream that quietly stops
 * applying updates is a miserable thing to debug.
 */
export function parseSSEPayload<T>(schema: z.ZodType<T>, raw: string, eventName: string): T | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    console.warn(`[sync] ${eventName}: payload is not valid JSON, ignoring frame`);
    return null;
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    console.warn(`[sync] ${eventName}: unexpected payload shape, ignoring frame`, parsed.error.issues);
    return null;
  }
  return parsed.data;
}
