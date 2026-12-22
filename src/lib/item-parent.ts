import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { canAcceptChild, canAddChild, MAX_CHILDREN_PER_ITEM } from "@/lib/item-tree";

export const PARENT_NOT_FOUND = "PARENT_NOT_FOUND";
export const MAX_DEPTH_EXCEEDED = "MAX_DEPTH_EXCEEDED";
export const MAX_CHILDREN_EXCEEDED = "MAX_CHILDREN_EXCEEDED";

export interface ParentRejection {
  ok: false;
  status: number;
  error: string;
  errorCode: string;
}

export type ParentCheck = { ok: true } | ParentRejection;

const NOT_FOUND: ParentRejection = {
  ok: false,
  status: 404,
  error: "Übergeordneter Eintrag nicht gefunden",
  errorCode: PARENT_NOT_FOUND,
};

/**
 * Checks that a sub-entry may be attached to `parentId`.
 *
 * Returns 404 (not 403) when the parent belongs to somebody else, so the API does
 * not leak which IDs exist.
 *
 * Uses `select` rather than `include`: the parent's `encryptedContent` can be up to
 * 100k characters and is never needed here.
 */
export async function validateParent(userId: string, parentId: string): Promise<ParentCheck> {
  const parent = await db.clipboardItem.findFirst({
    where: { id: parentId, userId },
    select: {
      id: true,
      parentId: true,
      parent: { select: { parentId: true } },
      _count: { select: { children: true } },
    },
  });

  if (!parent) return NOT_FOUND;

  if (!canAcceptChild(parent)) {
    return {
      ok: false,
      status: 422,
      error: "Maximale Verschachtelungstiefe erreicht — Unterpunkte gehen nur zwei Ebenen tief.",
      errorCode: MAX_DEPTH_EXCEEDED,
    };
  }

  if (!canAddChild(parent._count.children)) {
    return {
      ok: false,
      status: 422,
      error: `Maximal ${MAX_CHILDREN_PER_ITEM} Unterpunkte pro Eintrag.`,
      errorCode: MAX_CHILDREN_EXCEEDED,
    };
  }

  return { ok: true };
}

/**
 * True when a write failed because the parent row disappeared between validation
 * and insert (Postgres 23503 → Prisma P2003). Surfaced as the same 404 as a failed
 * validation: one situation for the user, one branch for the client.
 */
export function isMissingParentError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003";
}

/** The rejection to return when the parent turned out to be gone. */
export const parentNotFound = NOT_FOUND;

export type ResolvedParent = { ok: true; parentId: string | null } | ParentRejection;

/**
 * Validates the optional `parentId` of a create request.
 * A missing or null value means "root item" and is always allowed.
 */
export async function resolveParent(
  userId: string,
  parentId: string | null | undefined
): Promise<ResolvedParent> {
  if (parentId === undefined || parentId === null) return { ok: true, parentId: null };

  const check = await validateParent(userId, parentId);
  if (!check.ok) return check;

  return { ok: true, parentId };
}
