import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, errorResponse } from "@/lib/auth-utils";
import { createTextItemSchema, bulkDeleteSchema } from "@/lib/validations";
import { encrypt } from "@/lib/encryption";
import { encryptTitle } from "@/lib/title-encryption";
import { toItemDto } from "@/lib/item-dto";
import { fetchDescendants } from "@/lib/item-descendants";
import { resolveParent, isMissingParentError, parentNotFound } from "@/lib/item-parent";
import { collectSubtree, purgeItems } from "@/lib/item-deletion";
import { clipboardEvents } from "@/lib/sse-events";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const searchParams = request.nextUrl.searchParams;
    const cursor = searchParams.get("cursor");
    const limit = Math.min(parseInt(searchParams.get("limit") ?? "50", 10), 100);

    const dbUser = await db.user.findUnique({
      where: { id: user.id },
      select: { encryptionSalt: true },
    });
    if (!dbUser) {
      return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
    }

    // Pagination applies to ROOT items only. Their sub-entries ride along in the
    // same flat array, linked by parentId — the client builds the tree from that.
    const roots = await db.clipboardItem.findMany({
      where: { userId: user.id, parentId: null },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: { _count: { select: { children: true } } },
    });

    const hasMore = roots.length > limit;
    const resultItems = hasMore ? roots.slice(0, limit) : roots;

    const descendants = await fetchDescendants(
      user.id,
      resultItems.map((item) => item.id)
    );

    const decryptedItems = [...resultItems, ...descendants].map((item) =>
      toItemDto(item, dbUser.encryptionSalt)
    );

    return NextResponse.json({
      data: decryptedItems,
      meta: {
        nextCursor: hasMore ? resultItems[resultItems.length - 1].id : null,
        hasMore,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = createTextItemSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Ungültige Eingaben", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const dbUser = await db.user.findUnique({
      where: { id: user.id },
      select: { encryptionSalt: true },
    });
    if (!dbUser) {
      return NextResponse.json({ error: "Benutzer nicht gefunden" }, { status: 404 });
    }

    const parent = await resolveParent(user.id, parsed.data.parentId);
    if (!parent.ok) {
      return NextResponse.json(
        { error: parent.error, errorCode: parent.errorCode },
        { status: parent.status }
      );
    }

    const { encrypted, iv } = encrypt(parsed.data.content, dbUser.encryptionSalt);

    let item;
    try {
      item = await db.clipboardItem.create({
        data: {
          userId: user.id,
          parentId: parent.parentId,
          type: "TEXT",
          title: encryptTitle(parsed.data.title, dbUser.encryptionSalt),
          encryptedContent: encrypted,
          contentIv: iv,
          expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
        },
      });
    } catch (error) {
      // The parent was deleted between validation and insert.
      if (isMissingParentError(error)) {
        return NextResponse.json(
          { error: parentNotFound.error, errorCode: parentNotFound.errorCode },
          { status: parentNotFound.status }
        );
      }
      throw error;
    }

    const responseItem = toItemDto(item, dbUser.encryptionSalt);

    clipboardEvents.emit(user.id, {
      type: "item_created",
      data: { itemId: item.id, item: responseItem },
    });

    return NextResponse.json({ data: responseItem }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = bulkDeleteSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Ungültige Eingaben", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    // Always cascade — a bulk "promote" has no meaningful semantics. Going through
    // the shared helper also fixes a long-standing leak: this endpoint used to
    // delete rows without ever unlinking files or decrementing storageUsed.
    const subtree = await collectSubtree(user.id, parsed.data.ids);
    const deleted = await purgeItems(subtree);
    const deletedIds = subtree.map((row) => row.id);

    clipboardEvents.emit(user.id, {
      type: "item_deleted",
      data: { itemIds: deletedIds },
    });

    // Count comes from our own subtree expansion — Prisma's count would miss rows
    // removed by the foreign key cascade.
    return NextResponse.json({ data: { deleted } });
  } catch (error) {
    return errorResponse(error);
  }
}
