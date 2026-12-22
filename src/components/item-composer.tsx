"use client";

import { useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FileDropZone } from "@/components/file-drop-zone";
import { ExpirySelect, expiryToDate } from "@/components/expiry-select";
import { cn } from "@/lib/utils";
import type { Item } from "@/types/clipboard";

export interface ComposerInput {
  content: string;
  title?: string;
  expiresAt?: string;
  parentId?: string;
}

interface ItemComposerProps {
  /** `root` is the page-level composer, `child` the inline one inside an item. */
  variant?: "root" | "child";
  /** Set on the child variant — new entries and uploads attach to this item. */
  parentId?: string;
  /** Resolves true when the item was created, so the composer can clear itself. */
  onCreateText: (input: ComposerInput) => Promise<boolean>;
  onFileUploaded: (item: Item) => void;
  /** Only rendered on the child variant. */
  onCancel?: () => void;
  autoFocus?: boolean;
}

export function ItemComposer({
  variant = "root",
  parentId,
  onCreateText,
  onFileUploaded,
  onCancel,
  autoFocus = false,
}: ItemComposerProps) {
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [expiry, setExpiry] = useState("");
  const [saving, setSaving] = useState(false);

  const isChild = variant === "child";
  const titleFieldId = isChild ? "composer-title-child" : "composer-title-root";
  const contentFieldId = isChild ? "composer-content-child" : "composer-content-root";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || saving) return;

    setSaving(true);
    try {
      const created = await onCreateText({
        content: text,
        title: title.trim() || undefined,
        expiresAt: expiryToDate(expiry),
        parentId,
      });
      if (created) {
        setText("");
        setTitle("");
        setExpiry("");
      }
    } finally {
      setSaving(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3"
      data-testid={isChild ? "item-composer-child" : "item-composer-root"}
    >
      {/* Labels are sr-only: the placeholder carries the same words visually, but a
          placeholder alone is not an accessible name (a11y.md). */}
      <label htmlFor={titleFieldId} className="sr-only">
        Überschrift (optional)
      </label>
      <Input
        id={titleFieldId}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={200}
        placeholder="Überschrift (optional)"
        className={cn(isChild && "h-9")}
      />

      <label htmlFor={contentFieldId} className="sr-only">
        Inhalt
      </label>
      <Textarea
        id={contentFieldId}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        autoFocus={autoFocus}
        placeholder={
          isChild
            ? "Unterpunkt eingeben... (Strg+Enter zum Hinzufügen)"
            : "Text eingeben oder einfügen... (Strg+Enter zum Speichern)"
        }
        className={cn("resize-y", isChild ? "min-h-[64px]" : "min-h-[100px]")}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileDropZone onFileUploaded={onFileUploaded} parentId={parentId} />
          <ExpirySelect value={expiry} onChange={setExpiry} />
        </div>
        <div className="flex items-center gap-2">
          {isChild && onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
              Abbrechen
            </Button>
          )}
          {/* The root button stays "Speichern" so E2E selectors stay unambiguous
              when a child composer is open at the same time. */}
          <Button type="submit" size={isChild ? "sm" : "default"} disabled={saving || !text.trim()}>
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <Plus className="h-4 w-4" /> {isChild ? "Hinzufügen" : "Speichern"}
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
