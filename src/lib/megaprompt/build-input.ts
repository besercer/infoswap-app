/** Ceiling for the notes sent to the model — far below its context window, but it keeps a single press cheap. */
export const MAX_MEGAPROMPT_INPUT_CHARS = 60_000;

export interface NoteItem {
  id: string;
  parentId: string | null;
  title: string | null;
  createdAt: Date;
  /** Decrypted text for TEXT items, absent for files. */
  content?: string;
  fileName?: string | null;
  isMegaprompt: boolean;
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

/**
 * Renders a card and its sub-entries as nested <notiz> blocks, oldest first —
 * the order the thoughts were written down in.
 *
 * Tags rather than Markdown headings because the notes themselves often contain
 * Markdown, which would blur where one entry ends and the next begins. Generated
 * Megaprompts are left out: the previous one is passed separately, and earlier
 * output must not be mistaken for the user's own notes. Sub-entries written under
 * a Megaprompt (typically answers to its follow-up questions) are kept and moved
 * up to the Megaprompt's parent.
 */
export function buildNotes(root: NoteItem, descendants: readonly NoteItem[]): string {
  const megapromptParent = new Map<string, string | null>();
  for (const item of descendants) {
    if (item.isMegaprompt) megapromptParent.set(item.id, item.parentId);
  }

  const childrenOf = new Map<string, NoteItem[]>();
  for (const item of descendants) {
    if (item.isMegaprompt || item.parentId === null) continue;
    const parentId = megapromptParent.get(item.parentId) ?? item.parentId;
    const siblings = childrenOf.get(parentId);
    if (siblings) siblings.push(item);
    else childrenOf.set(parentId, [item]);
  }

  const render = (item: NoteItem, depth: number): string => {
    const indent = "  ".repeat(depth);
    const title = item.title ? ` titel="${escapeAttribute(item.title)}"` : "";
    const body =
      item.content !== undefined ? item.content.trim() : `[Datei: ${item.fileName ?? "ohne Namen"}]`;
    const children = [...(childrenOf.get(item.id) ?? [])]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((child) => render(child, depth + 1));

    return [`${indent}<notiz${title}>`, body, ...children, `${indent}</notiz>`].join("\n");
  };

  return render(root, 0);
}
