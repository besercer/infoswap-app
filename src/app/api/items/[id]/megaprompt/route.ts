import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, errorResponse } from "@/lib/auth-utils";
import { encrypt } from "@/lib/encryption";
import { encryptTitle } from "@/lib/title-encryption";
import { toItemDto, type ItemDto } from "@/lib/item-dto";
import { fetchDescendants } from "@/lib/item-descendants";
import { resolveParent, isMissingParentError, parentNotFound } from "@/lib/item-parent";
import { checkRateLimit, rateLimitResponse, MEGAPROMPT_RATE_LIMIT } from "@/lib/rate-limit";
import { clipboardEvents } from "@/lib/sse-events";
import { buildNotes, MAX_MEGAPROMPT_INPUT_CHARS, type NoteItem } from "@/lib/megaprompt/build-input";
import { buildInstructions, buildUserMessage } from "@/lib/megaprompt/instructions";
import { generateText, isMegapromptEnabled, LlmError, type LlmErrorCode } from "@/lib/megaprompt/openai";
import { isMegapromptTarget } from "@/lib/megaprompt/targets";

const MEGAPROMPT_TITLE = "Megaprompt";
/** Same ceiling as a hand-written text entry (createTextItemSchema). */
const MAX_CONTENT_CHARS = 100_000;

const LLM_STATUS: Record<LlmErrorCode, number> = {
  LLM_UNAVAILABLE: 502,
  LLM_EMPTY: 502,
  LLM_TIMEOUT: 504,
};

function problem(status: number, errorCode: string, error: string): NextResponse {
  return NextResponse.json({ error, errorCode }, { status });
}

function toNote(dto: ItemDto, isMegaprompt: boolean): NoteItem {
  return {
    id: dto.id,
    parentId: dto.parentId,
    title: dto.title,
    createdAt: dto.createdAt,
    isMegaprompt,
    ...("content" in dto ? { content: dto.content } : { fileName: dto.fileName }),
  };
}

/**
 * Generates a Megaprompt from a card and its sub-entries and stores it as a
 * sub-entry of that card. A second press replaces the previous one in place and
 * hands it to the model, so the prompt is refined rather than rewritten.
 *
 * The decrypted notes leave the server for OpenAI here — see ADR-012.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    if (!isMegapromptEnabled()) {
      return problem(404, "MEGAPROMPT_DISABLED", "Megaprompt ist auf diesem Server nicht eingerichtet");
    }
    const { id } = await params;

    const rateLimit = await checkRateLimit(request, MEGAPROMPT_RATE_LIMIT, user.id);
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.resetAt);

    const [dbUser, root] = await Promise.all([
      db.user.findUnique({
        where: { id: user.id },
        select: { encryptionSalt: true, megapromptTarget: true, megapromptReasoning: true },
      }),
      db.clipboardItem.findFirst({ where: { id, userId: user.id } }),
    ]);
    if (!dbUser) return problem(404, "USER_NOT_FOUND", "Benutzer nicht gefunden");
    if (!root) return problem(404, "ITEM_NOT_FOUND", "Eintrag nicht gefunden");
    if (root.isMegaprompt) {
      return problem(422, "MEGAPROMPT_SOURCE", "Aus einem Megaprompt lässt sich kein Megaprompt erzeugen");
    }

    const salt = dbUser.encryptionSalt;
    const descendants = await fetchDescendants(user.id, [root.id]);
    const previous = descendants.find((row) => row.parentId === root.id && row.isMegaprompt);

    const notes = buildNotes(
      toNote(toItemDto(root, salt), false),
      descendants.map((row) => toNote(toItemDto(row, salt), row.isMegaprompt))
    );
    if (notes.length > MAX_MEGAPROMPT_INPUT_CHARS) {
      return problem(413, "INPUT_TOO_LARGE", "Die Karte ist zu umfangreich für einen Megaprompt");
    }

    // Check the depth and child limits BEFORE paying for a generation.
    if (!previous) {
      const parent = await resolveParent(user.id, root.id);
      if (!parent.ok) return problem(parent.status, parent.errorCode, parent.error);
    }

    const previousDto = previous ? toItemDto(previous, salt) : null;
    const previousText = previousDto && "content" in previousDto ? previousDto.content : null;
    const target = isMegapromptTarget(dbUser.megapromptTarget) ? dbUser.megapromptTarget : "claude";

    let text: string;
    try {
      text = await generateText(
        buildInstructions({ target, reasoning: dbUser.megapromptReasoning }),
        buildUserMessage(notes, previousText)
      );
    } catch (error) {
      if (!(error instanceof LlmError)) throw error;
      console.error("[megaprompt]", error.code, error.message);
      return problem(LLM_STATUS[error.code], error.code, "Die KI hat keinen Megaprompt geliefert");
    }

    const { encrypted, iv } = encrypt(text.slice(0, MAX_CONTENT_CHARS), salt);
    const content = { encryptedContent: encrypted, contentIv: iv };

    if (previous) {
      try {
        const updated = await db.clipboardItem.update({
          where: { id: previous.id },
          data: content,
          include: { _count: { select: { children: true } } },
        });
        const dto = toItemDto(updated, salt);
        clipboardEvents.emit(user.id, { type: "item_updated", data: { itemId: dto.id, item: dto } });
        return NextResponse.json({ data: dto });
      } catch (error) {
        // Deleted while the model was thinking — fall through and create a new one.
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025")) {
          throw error;
        }
      }
    }

    let created;
    try {
      created = await db.clipboardItem.create({
        data: {
          userId: user.id,
          parentId: root.id,
          type: "TEXT",
          title: encryptTitle(MEGAPROMPT_TITLE, salt),
          isMegaprompt: true,
          ...content,
        },
      });
    } catch (error) {
      // The card was deleted while the model was thinking.
      if (isMissingParentError(error)) {
        return problem(parentNotFound.status, parentNotFound.errorCode, parentNotFound.error);
      }
      throw error;
    }

    const dto = toItemDto(created, salt);
    clipboardEvents.emit(user.id, { type: "item_created", data: { itemId: dto.id, item: dto } });
    return NextResponse.json({ data: dto }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
