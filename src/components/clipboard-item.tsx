"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  Copy,
  Check,
  Trash2,
  Pin,
  PinOff,
  Download,
  ListPlus,
  ChevronRight,
  Pencil,
  Sparkles,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FilePreview } from "@/components/file-preview";
import { MarkdownContent } from "@/components/markdown-content";
import { cn, formatBytes, formatRelativeTime, formatSubitemCount } from "@/lib/utils";
import { itemLabel, subitemsRegionId } from "@/lib/clipboard-tree";
import type { Item } from "@/types/clipboard";

interface ClipboardItemProps {
  item: Item;
  onDelete: (id: string) => void;
  onTogglePin: (id: string) => void;
  /** 0 = root. Only affects density; the hierarchy itself lives in ClipboardItemNode. */
  depth?: number;
  /** Direct sub-entries. Drives the disclosure row. */
  childCount?: number;
  expanded?: boolean;
  onToggleExpand?: (id: string) => void;
  /** Omitted at the deepest level — that is what hides the "add sub-entry" action. */
  onAddChild?: (id: string) => void;
  /** null clears the heading. Omitted means the item cannot be renamed. */
  onRename?: (id: string, title: string | null) => void;
  /**
   * Builds a Megaprompt from this item and its sub-entries. Omitted when the
   * server has no model configured, at the deepest level, and on a Megaprompt.
   */
  onGeneratePrompt?: (id: string) => Promise<void>;
}

export function ClipboardItem({
  item,
  onDelete,
  onTogglePin,
  depth = 0,
  childCount = 0,
  expanded = false,
  onToggleExpand,
  onAddChild,
  onRename,
  onGeneratePrompt,
}: ClipboardItemProps) {
  const [copied, setCopied] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");

  function startEditingTitle() {
    setTitleDraft(item.title ?? "");
    setEditingTitle(true);
  }

  /**
   * Saves on submit and on blur. Escape discards. An empty value clears the title,
   * which is how you get rid of one again.
   */
  function submitTitle(e?: React.FormEvent) {
    e?.preventDefault();
    if (!editingTitle) return;
    setEditingTitle(false);

    const next = titleDraft.trim();
    if (next === (item.title ?? "")) return;
    onRename?.(item.id, next === "" ? null : next);
  }

  async function handleCopy() {
    if (item.type !== "TEXT" || !item.content) return;

    try {
      await navigator.clipboard.writeText(item.content);
      setCopied(true);
      toast.success("Kopiert!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Kopieren fehlgeschlagen. Bitte manuell auswählen.");
    }
  }

  async function handleGeneratePrompt() {
    if (!onGeneratePrompt || generating) return;
    setGenerating(true);
    try {
      await onGeneratePrompt(item.id);
    } finally {
      setGenerating(false);
    }
  }

  function handleDownload() {
    window.open(`/api/items/${item.id}/download`, "_blank");
  }

  return (
    <div
      // Focusable so focus can be moved here after a sub-entry is deleted.
      id={`item-${item.id}`}
      tabIndex={-1}
      data-depth={depth}
      className={cn(
        "group relative rounded-lg border transition-colors hover:bg-accent/50",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        depth > 0 ? "p-3" : "p-4",
        item.isPinned && "border-primary/30 bg-primary/5"
      )}
      data-testid="clipboard-item"
    >
      {/* Wraps on mobile so the action bar gets its own row — that is what keeps a
          three-level tree inside 320px without horizontal scrolling. */}
      <div className="flex flex-wrap items-start gap-3 sm:flex-nowrap">
        {/* Content */}
        <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
          {/* Only rendered when a title was set — never the file name, which is
              already shown below and would otherwise appear twice. */}
          {editingTitle ? (
            <form onSubmit={submitTitle} className="mb-1">
              <label htmlFor={`title-${item.id}`} className="sr-only">
                Überschrift
              </label>
              <Input
                id={`title-${item.id}`}
                value={titleDraft}
                autoFocus
                maxLength={200}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={submitTitle}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    // Stop here so the key does not travel further up the page.
                    e.stopPropagation();
                    setEditingTitle(false);
                  }
                }}
                className="h-8"
              />
            </form>
          ) : (
            item.title && (
              <h2 className="mb-1 font-medium">
                <button
                  type="button"
                  onClick={startEditingTitle}
                  title="Überschrift ändern"
                  className="block max-w-full truncate rounded text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {item.title}
                </button>
              </h2>
            )
          )}

          {item.type === "TEXT" ? (
            <MarkdownContent content={item.content ?? ""} />
          ) : (
            <div className="flex items-start gap-3">
              <FilePreview
                itemId={item.id}
                mimeType={item.mimeType}
                fileName={item.fileName}
              />
              <div className="min-w-0">
                <p className="truncate font-medium">{item.fileName ?? "Datei"}</p>
                <p className="text-xs text-muted-foreground">
                  {item.fileSize ? formatBytes(item.fileSize) : ""}{" "}
                  {item.mimeType ? `(${item.mimeType})` : ""}
                </p>
              </div>
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {/* Deliberately NOT hover-gated: if the counter only appeared on hover,
                nobody would know an item has sub-entries at all. */}
            {childCount > 0 && onToggleExpand && (
              <button
                type="button"
                onClick={() => onToggleExpand(item.id)}
                aria-expanded={expanded}
                aria-controls={expanded ? subitemsRegionId(item.id) : undefined}
                aria-label={`${formatSubitemCount(childCount)} zu „${itemLabel(item)}“`}
                data-testid="subitem-toggle"
                className={cn(
                  "-ml-1 inline-flex min-h-11 items-center gap-1 rounded-md bg-secondary/60 px-2",
                  "font-medium text-foreground transition-colors duration-150 hover:bg-secondary",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  "focus-visible:ring-offset-1 motion-reduce:transition-none sm:min-h-0 sm:py-1"
                )}
              >
                <ChevronRight
                  aria-hidden="true"
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-150 motion-reduce:transition-none",
                    expanded && "rotate-90"
                  )}
                />
                {formatSubitemCount(childCount)}
              </button>
            )}
            <span>{formatRelativeTime(new Date(item.createdAt))}</span>
            {item.expiresAt && (
              <span className="rounded bg-orange-100 px-1.5 py-0.5 text-orange-700 dark:bg-orange-950 dark:text-orange-300">
                Läuft ab {formatRelativeTime(new Date(item.expiresAt))}
              </span>
            )}
            {/* No pencil in the action bar: a fifth icon button does not fit 320px
                at the deepest level. Same visibility rules as the action bar. */}
            {onRename && !item.title && !editingTitle && (
              <button
                type="button"
                onClick={startEditingTitle}
                data-testid="add-title"
                className={cn(
                  "inline-flex items-center gap-1 rounded px-1 underline-offset-2 hover:underline",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  "transition-opacity duration-150 motion-reduce:transition-none",
                  "sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                )}
              >
                <Pencil aria-hidden="true" className="h-3 w-3" />
                Überschrift
              </button>
            )}
          </div>
        </div>

        {/* Actions.
            Below `sm` the bar is always visible — touch devices have no hover, so
            the previous opacity-0 made every action unreachable there.
            The `sm:` prefix must sit on opacity-0 AND on both reveal variants: with
            an unprefixed `focus-within:opacity-100` the media-query rule would sort
            later and win, silently killing the keyboard reveal on desktop. */}
        <div
          className={cn(
            "ml-auto flex shrink-0 flex-wrap items-center gap-2 transition-opacity duration-150",
            "motion-reduce:transition-none sm:ml-0 sm:gap-1 sm:opacity-0",
            "sm:group-hover:opacity-100 sm:focus-within:opacity-100",
            // Keep the spinner visible after the pointer leaves the card.
            generating && "sm:opacity-100"
          )}
        >
          {item.type === "TEXT" ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={handleCopy}
              title="In Zwischenablage kopieren"
              className="h-11 w-11 sm:h-8 sm:w-8"
            >
              {copied ? (
                <Check className="h-4 w-4 text-green-500" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span className="sr-only">Kopieren</span>
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              onClick={handleDownload}
              title="Herunterladen"
              className="h-11 w-11 sm:h-8 sm:w-8"
            >
              <Download className="h-4 w-4" />
              <span className="sr-only">Herunterladen</span>
            </Button>
          )}
          {onAddChild && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onAddChild(item.id)}
              title="Unterpunkt hinzufügen"
              className="h-11 w-11 sm:h-8 sm:w-8"
            >
              <ListPlus className="h-4 w-4" />
              <span className="sr-only">Unterpunkt hinzufügen</span>
            </Button>
          )}
          {onGeneratePrompt && (
            <Button
              variant="ghost"
              size="icon"
              onClick={handleGeneratePrompt}
              disabled={generating}
              aria-busy={generating}
              title="Megaprompt erstellen"
              data-testid="generate-megaprompt"
              className="h-11 w-11 sm:h-8 sm:w-8"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span className="sr-only">
                {generating ? "Megaprompt wird erstellt" : "Megaprompt erstellen"}
              </span>
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onTogglePin(item.id)}
            title={item.isPinned ? "Lösen" : "Anheften"}
            className="h-11 w-11 sm:h-8 sm:w-8"
          >
            {item.isPinned ? (
              <PinOff className="h-4 w-4" />
            ) : (
              <Pin className="h-4 w-4" />
            )}
            <span className="sr-only">{item.isPinned ? "Lösen" : "Anheften"}</span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onDelete(item.id)}
            title="Löschen"
            className="h-11 w-11 text-destructive hover:text-destructive sm:h-8 sm:w-8"
          >
            <Trash2 className="h-4 w-4" />
            <span className="sr-only">Löschen</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
