import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, errorResponse } from "@/lib/auth-utils";
import { updateItemSchema, deleteStrategySchema, type DeleteStrategy } from "@/lib/validations";
import { encrypt } from "@/lib/encryption";
import { decryptTitle, encryptTitle } from "@/lib/title-encryption";
import { toItemDto } from "@/lib/item-dto";
import { collectSubtree, purgeItems, promoteChildrenAndDelete } from "@/lib/item-deletion";
import { buildPromoteEvents } from "@/lib/item-tree";
import { clipboardEvents } from "@/lib/sse-events";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;

    const item = await db.clipboardItem.findFirst({
      where: { id, userId: user.id },
      include: { _count: { select: { children: true } } },
    });
    if (!item) {
      return NextResponse.json({ error: "Eintrag nicht gefunden" }, { status: 404 });
    }

    const dbUser = await db.user.findUnique({
      where: { id: user.id },
      select: { encryptionSalt: true },
    });
    if (!dbUser) {
      return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
    }

    return NextResponse.json({ data: toItemDto(item, dbUser.encryptionSalt) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const body = await request.json();
    const parsed = updateItemSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Ungültige Eingaben", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const item = await db.clipboardItem.findFirst({
      where: { id, userId: user.id },
    });
    if (!item) {
      return NextResponse.json({ error: "Eintrag nicht gefunden" }, { status: 404 });
    }

    const dbUser = await db.user.findUnique({
      where: { id: user.id },
      select: { encryptionSalt: true },
    });
    if (!dbUser) {
      return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};

    if (parsed.data.isPinned !== undefined) {
      updateData.isPinned = parsed.data.isPinned;
    }

    if (parsed.data.title !== undefined) {
      updateData.title = encryptTitle(parsed.data.title, dbUser.encryptionSalt);
    }

    if (parsed.data.expiresAt !== undefined) {
      updateData.expiresAt = parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null;
    }

    if (parsed.data.content !== undefined && item.type === "TEXT") {
      const { encrypted, iv } = encrypt(parsed.data.content, dbUser.encryptionSalt);
      updateData.encryptedContent = encrypted;
      updateData.contentIv = iv;
    }

    // updateMany, scoped by userId, rather than update({ where: { id } }). The
    // findFirst above already checked ownership, but that leaves a window in
    // which the write itself is unscoped — the one query in this file that did
    // not carry userId. A zero count means the row changed hands or vanished in
    // between, and we say "not found" rather than reporting a phantom success.
    const { count } = await db.clipboardItem.updateMany({
      where: { id, userId: user.id },
      data: updateData,
    });
    if (count === 0) {
      return NextResponse.json({ error: "Eintrag nicht gefunden" }, { status: 404 });
    }

    const updated = await db.clipboardItem.findFirstOrThrow({
      where: { id, userId: user.id },
      select: { id: true, parentId: true, title: true, isPinned: true, updatedAt: true },
    });

    clipboardEvents.emit(user.id, {
      type: "item_updated",
      data: {
        itemId: updated.id,
        item: {
          id: updated.id,
          parentId: updated.parentId,
          title: decryptTitle(updated.title, dbUser.encryptionSalt),
          isPinned: updated.isPinned,
          updatedAt: updated.updatedAt,
        },
      },
    });

    return NextResponse.json({ data: { id: updated.id, updatedAt: updated.updatedAt } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;

    const rawStrategy = request.nextUrl.searchParams.get("strategy");
    let strategy: DeleteStrategy | null = null;
    if (rawStrategy !== null) {
      const parsed = deleteStrategySchema.safeParse(rawStrategy);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Ungültige Löschstrategie. Erlaubt: cascade, promote." },
          { status: 400 }
        );
      }
      strategy = parsed.data;
    }

    const item = await db.clipboardItem.findFirst({
      where: { id, userId: user.id },
      include: { _count: { select: { children: true } } },
    });
    if (!item) {
      return NextResponse.json({ error: "Eintrag nicht gefunden" }, { status: 404 });
    }

    const childCount = item._count.children;

    // Without an explicit strategy we refuse to touch a subtree. Protects clients
    // that predate sub-entries from silently deleting more than they asked for.
    if (childCount > 0 && strategy === null) {
      return NextResponse.json(
        {
          error: "Dieser Eintrag hat Unterpunkte. Wähle, was mit ihnen passieren soll.",
          errorCode: "ITEM_HAS_CHILDREN",
          childCount,
        },
        { status: 409 }
      );
    }

    if (strategy === "promote") {
      const promotedIds = await promoteChildrenAndDelete(user.id, item);

      clipboardEvents.emit(user.id, { type: "item_deleted", data: { itemId: id } });
      for (const event of buildPromoteEvents(promotedIds, item.parentId)) {
        clipboardEvents.emit(user.id, event);
      }

      return NextResponse.json({ data: { deleted: true, promotedIds } });
    }

    // Default and `cascade` behave the same; for a childless item the subtree is
    // just the item itself, so this keeps the previous single-item semantics.
    const subtree = await collectSubtree(user.id, [id]);
    await purgeItems(subtree);
    const deletedIds = subtree.map((row) => row.id);

    clipboardEvents.emit(user.id, {
      type: "item_deleted",
      data: deletedIds.length > 1 ? { itemIds: deletedIds } : { itemId: id },
    });

    return NextResponse.json({ data: { deleted: true, deletedIds } });
  } catch (error) {
    return errorResponse(error);
  }
}
