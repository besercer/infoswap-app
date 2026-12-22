"use client";

import { ClipboardItem } from "@/components/clipboard-item";
import { ItemComposer, type ComposerInput } from "@/components/item-composer";
import { MAX_ITEM_DEPTH, subitemsRegionId, type ChildrenMap } from "@/lib/clipboard-tree";
import type { Item } from "@/types/clipboard";

interface ClipboardItemNodeProps {
  item: Item;
  depth: number;
  childrenOf: ChildrenMap;
  expandedIds: ReadonlySet<string>;
  composerParentId: string | null;
  onToggleExpand: (id: string) => void;
  onAddChild: (id: string) => void;
  onCloseComposer: () => void;
  onCreateText: (input: ComposerInput) => Promise<boolean>;
  onFileUploaded: (item: Item) => void;
  onDelete: (id: string) => void;
  onTogglePin: (id: string) => void;
  onRename: (id: string, title: string | null) => void;
  /** Omitted when the server has no model configured. */
  onGeneratePrompt?: (id: string) => Promise<void>;
}

/**
 * One item plus its sub-entries, recursively.
 *
 * The children region is a SIBLING of the card, never a descendant of it. Nesting it
 * inside would put a `.group` inside a `.group`: the parent's `hover:bg-accent/50`
 * would then paint behind every descendant card, and `focus-within` (which is not a
 * group variant) would reveal the ancestor's action bar whenever a grandchild button
 * took focus.
 */
export function ClipboardItemNode({
  item,
  depth,
  childrenOf,
  expandedIds,
  composerParentId,
  onToggleExpand,
  onAddChild,
  onCloseComposer,
  onCreateText,
  onFileUploaded,
  onDelete,
  onTogglePin,
  onRename,
  onGeneratePrompt,
}: ClipboardItemNodeProps) {
  const children = childrenOf.get(item.id) ?? [];
  const isExpanded = expandedIds.has(item.id);
  const composerOpen = composerParentId === item.id;
  const canHaveChildren = depth < MAX_ITEM_DEPTH - 1;

  // Rendered conditionally rather than hidden: FilePreview fires a thumbnail request
  // per FILE item on mount, so keeping collapsed subtrees mounted would load
  // thumbnails nobody is looking at.
  const showRegion = (isExpanded && children.length > 0) || composerOpen;

  return (
    <li className="relative">
      <ClipboardItem
        item={item}
        depth={depth}
        childCount={children.length}
        expanded={isExpanded}
        onToggleExpand={onToggleExpand}
        onAddChild={canHaveChildren ? onAddChild : undefined}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
        onRename={onRename}
        onGeneratePrompt={canHaveChildren && !item.isMegaprompt ? onGeneratePrompt : undefined}
      />

      {showRegion && (
        <div
          id={subitemsRegionId(item.id)}
          data-testid="subitem-region"
          className="ml-2 mt-2 space-y-2 border-l-2 border-border pl-2 duration-200 animate-in fade-in-0 slide-in-from-top-1 motion-reduce:animate-none sm:ml-4 sm:pl-4"
        >
          {isExpanded && children.length > 0 && (
            <ul className="space-y-2" role="list">
              {children.map((child) => (
                <ClipboardItemNode
                  key={child.id}
                  item={child}
                  depth={depth + 1}
                  childrenOf={childrenOf}
                  expandedIds={expandedIds}
                  composerParentId={composerParentId}
                  onToggleExpand={onToggleExpand}
                  onAddChild={onAddChild}
                  onCloseComposer={onCloseComposer}
                  onCreateText={onCreateText}
                  onFileUploaded={onFileUploaded}
                  onDelete={onDelete}
                  onTogglePin={onTogglePin}
                  onRename={onRename}
                  onGeneratePrompt={onGeneratePrompt}
                />
              ))}
            </ul>
          )}

          {/* At the bottom, where the new sub-entry will appear (children are
              ordered oldest first). */}
          {composerOpen && (
            <ItemComposer
              variant="child"
              parentId={item.id}
              autoFocus
              onCreateText={onCreateText}
              onFileUploaded={onFileUploaded}
              onCancel={onCloseComposer}
            />
          )}
        </div>
      )}
    </li>
  );
}
