"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { ClipboardItemNode } from "@/components/clipboard-item-node";
import { ItemComposer, type ComposerInput } from "@/components/item-composer";
import { useClipboardSync } from "@/hooks/use-clipboard-sync";
import { SyncStatusIndicator } from "@/components/sync-status";
import { StorageBar } from "@/components/storage-bar";
import { useAutoCopy } from "@/hooks/use-auto-copy";
import { useMegaprompt } from "@/hooks/use-megaprompt";
import {
  ConfirmDeleteDialog,
  type DeleteRequest,
  type DeleteStrategy,
} from "@/components/confirm-delete-dialog";
import {
  buildTree,
  compareRoots,
  countDescendants,
  descendantIds,
  itemLabel,
} from "@/lib/clipboard-tree";
import { formatSubitemCount } from "@/lib/utils";
import type { Item } from "@/types/clipboard";
import { apiFetch } from "@/lib/api-client";

/** Focus target when a deleted item had no parent to fall back to. */
const ROOT_LIST = "__root__";

interface ClipboardViewProps {
  /** Whether the server has a model configured for Megaprompts. */
  megapromptEnabled?: boolean;
}

export function ClipboardView({ megapromptEnabled = false }: ClipboardViewProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [storageRefresh, setStorageRefresh] = useState(0);
  // Collapsed by default. Session-only on purpose: reading localStorage in a
  // useState initializer of an SSR'd client component causes a hydration mismatch.
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(new Set());
  const [composerParentId, setComposerParentId] = useState<string | null>(null);
  const [deleteRequest, setDeleteRequest] = useState<DeleteRequest | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [focusRequest, setFocusRequest] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // Suppress SSE item_created events briefly after local mutations
  const suppressSSECreated = useRef(false);
  const generateMegaprompt = useMegaprompt({ setItems, setExpandedIds, suppressSSECreated });

  const fetchItems = useCallback(async () => {
    try {
      const res = await apiFetch("/api/items");
      if (!res.ok) throw new Error("Laden fehlgeschlagen");
      const data = await res.json();
      setItems(data.data);
    } catch {
      toast.error("Einträge konnten nicht geladen werden.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  // SSE Auto-Sync
  const { status: syncStatus } = useClipboardSync({
    onItemCreated: useCallback((data) => {
      const item = data.item as unknown as Item | undefined;
      if (item?.id) {
        // Skip SSE creates briefly after local mutation (prevents race condition duplicates)
        if (suppressSSECreated.current) return;
        setItems((prev) => {
          if (prev.some((i) => i.id === item.id)) return prev;
          return [item, ...prev];
        });
      }
    }, []),
    onItemUpdated: useCallback((data) => {
      const updates = data.item as unknown as Partial<Item> | undefined;
      if (updates && data.itemId) {
        setItems((prev) =>
          prev.map((i) => (i.id === data.itemId ? { ...i, ...updates } : i))
        );
      }
    }, []),
    onItemDeleted: useCallback((data) => {
      if (data.itemId) {
        setItems((prev) => prev.filter((i) => i.id !== data.itemId));
      }
      if (data.itemIds) {
        const ids = new Set(data.itemIds as string[]);
        setItems((prev) => prev.filter((i) => !ids.has(i.id)));
      }
    }, []),
  });



  async function handleCreateText(input: ComposerInput): Promise<boolean> {
    suppressSSECreated.current = true;
    try {
      const res = await apiFetch("/api/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });

      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error ?? "Speichern fehlgeschlagen.");
        return false;
      }

      const data = await res.json();
      setItems((prev) => [data.data, ...prev]);
      setStorageRefresh((n) => n + 1);
      toast.success("Gespeichert!");
      return true;
    } catch {
      toast.error("Verbindung zum Server fehlgeschlagen.");
      return false;
    } finally {
      setTimeout(() => {
        suppressSSECreated.current = false;
      }, 1000);
    }
  }

  /**
   * Entry point for every delete. Childless items keep the instant optimistic path
   * with its undo toast; items with sub-entries go through the dialog, because the
   * user has to choose what happens to the subtree.
   */
  function requestDelete(id: string) {
    const item = items.find((i) => i.id === id);
    if (!item) return;

    const children = tree.childrenOf.get(id) ?? [];
    if (children.length === 0) {
      void deleteSingle(item);
      return;
    }

    openDeleteDialog(item, children.length);
  }

  /**
   * Opens the dialog for an item known to have sub-entries.
   *
   * `serverChildCount` is only the number of DIRECT children, so when the client tree
   * knows about grandchildren we take the larger total.
   */
  function openDeleteDialog(item: Item, serverChildCount: number) {
    const clientTotal = 1 + countDescendants(tree.childrenOf, item.id);
    setDeleteRequest({
      id: item.id,
      label: itemLabel(item),
      childCount: serverChildCount,
      totalCount: Math.max(clientTotal, 1 + serverChildCount),
    });
  }

  async function deleteSingle(item: Item) {
    setItems((prev) => prev.filter((i) => i.id !== item.id));

    try {
      const res = await apiFetch(`/api/items/${item.id}`, { method: "DELETE" });

      // The server is the authority on whether sub-entries exist. Our local check is
      // only an optimisation, and it can be out of date — for example when another
      // tab added a sub-entry. Ask instead of reporting a failure.
      if (res.status === 409) {
        const data = await res.json();
        setItems((prev) => [...prev, item].sort(compareRoots));
        openDeleteDialog(item, data.childCount ?? 1);
        return;
      }

      if (!res.ok) throw new Error();

      setStorageRefresh((n) => n + 1);
      toast("Eintrag gelöscht.", {
        action: {
          label: "Rückgängig",
          onClick: () => {
            setItems((prev) => [...prev, item].sort(compareRoots));
          },
        },
        duration: 5000,
      });
    } catch {
      // Sorted, like the other two restore paths above. Without it a failed
      // delete drops the entry at the bottom of the list instead of putting it
      // back where it was.
      setItems((prev) => [...prev, item].sort(compareRoots));
      toast.error("Löschen fehlgeschlagen.");
    }
  }

  async function deleteSubtree(id: string, strategy: DeleteStrategy) {
    const item = items.find((i) => i.id === id);
    if (!item) return;

    const snapshot = items;
    const doomed = new Set(
      strategy === "cascade" ? [id, ...descendantIds(tree.childrenOf, id)] : [id]
    );
    const promoteTo = item.parentId;
    const promotedCount = (tree.childrenOf.get(id) ?? []).length;

    setDeleteBusy(true);
    setItems((prev) =>
      prev
        .filter((i) => !doomed.has(i.id))
        .map((i) => (strategy === "promote" && i.parentId === id ? { ...i, parentId: promoteTo } : i))
    );
    setDeleteRequest(null);
    if (composerParentId !== null && doomed.has(composerParentId)) setComposerParentId(null);
    // The trigger button is gone now, so focus would otherwise fall to <body>.
    setFocusRequest(promoteTo ?? ROOT_LIST);

    try {
      const res = await apiFetch(`/api/items/${id}?strategy=${strategy}`, { method: "DELETE" });

      if (res.status === 409) {
        // Should not happen — we always send a strategy here — but restoring and
        // re-asking is the safe response if it ever does.
        const data = await res.json();
        setItems(snapshot);
        openDeleteDialog(item, data.childCount ?? 1);
        return;
      }

      if (!res.ok) throw new Error();

      setStorageRefresh((n) => n + 1);
      // No undo offered here: the existing one only restores local state, which
      // would be an outright lie for a whole subtree. The dialog was the checkpoint.
      toast.success(
        strategy === "cascade"
          ? `${doomed.size} Einträge gelöscht.`
          : `Eintrag gelöscht. ${formatSubitemCount(promotedCount)} eine Ebene höher.`
      );
    } catch {
      setItems(snapshot);
      toast.error("Löschen fehlgeschlagen.");
    } finally {
      setDeleteBusy(false);
    }
  }

  async function handleTogglePin(id: string) {
    const item = items.find((i) => i.id === id);
    if (!item) return;

    const newPinned = !item.isPinned;
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, isPinned: newPinned } : i))
    );

    try {
      const res = await apiFetch(`/api/items/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned: newPinned }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, isPinned: !newPinned } : i))
      );
      toast.error("Änderung fehlgeschlagen.");
    }
  }

  async function handleRename(id: string, title: string | null) {
    const previous = items.find((i) => i.id === id)?.title ?? null;
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, title } : i)));

    try {
      const res = await apiFetch(`/api/items/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setItems((prev) => prev.map((i) => (i.id === id ? { ...i, title: previous } : i)));
      toast.error("Überschrift konnte nicht gespeichert werden.");
    }
  }

  function handleFileUploaded(item: Item) {
    suppressSSECreated.current = true;
    setItems((prev) => {
      if (prev.some((i) => i.id === item.id)) return prev;
      return [item, ...prev];
    });

    // Reveal the new sub-entry where it landed.
    const parentId = item.parentId;
    if (parentId !== null) {
      setExpandedIds((prev) => new Set(prev).add(parentId));
    }

    setStorageRefresh((n) => n + 1);
    setTimeout(() => { suppressSSECreated.current = false; }, 1000);
  }

  function handleToggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        // A collapsed item must not keep an invisible composer open.
        if (composerParentId === id) setComposerParentId(null);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function handleAddChild(id: string) {
    setExpandedIds((prev) => new Set(prev).add(id));
    // One composer at a time — otherwise every open one mounts its own upload
    // queue with its own in-flight requests.
    setComposerParentId(id);
  }

  const tree = useMemo(() => buildTree(items), [items]);
  const sortedItems = useMemo(() => [...items].sort(compareRoots), [items]);

  // Move focus somewhere sensible after the element that had it was deleted.
  useEffect(() => {
    if (focusRequest === null) return;
    const target =
      focusRequest === ROOT_LIST
        ? listRef.current
        : document.getElementById(`item-${focusRequest}`);
    target?.focus();
    setFocusRequest(null);
  }, [focusRequest]);

  // Auto-copy newest text item (opt-in via localStorage)
  useAutoCopy(sortedItems);

  return (
    <div className="space-y-6">
      {/* Sync Status + Storage */}
      <div className="flex items-center justify-between">
        <StorageBar refreshTrigger={storageRefresh} />
        <SyncStatusIndicator status={syncStatus} />
      </div>

      {/* Text Input */}
      <ItemComposer onCreateText={handleCreateText} onFileUploaded={handleFileUploaded} />

      {/* Items List */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : sortedItems.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center">
          <p className="text-muted-foreground">
            Noch keine Einträge. Füge deinen ersten Text-Schnipsel hinzu oder lade eine Datei hoch.
          </p>
        </div>
      ) : (
        <ul
          ref={listRef}
          tabIndex={-1}
          role="list"
          aria-label="Einträge"
          className="space-y-3 focus-visible:outline-none"
        >
          {tree.roots.map((item) => (
            <ClipboardItemNode
              key={item.id}
              item={item}
              depth={0}
              childrenOf={tree.childrenOf}
              expandedIds={expandedIds}
              composerParentId={composerParentId}
              onToggleExpand={handleToggleExpand}
              onAddChild={handleAddChild}
              onCloseComposer={() => setComposerParentId(null)}
              onCreateText={handleCreateText}
              onFileUploaded={handleFileUploaded}
              onDelete={requestDelete}
              onTogglePin={handleTogglePin}
              onRename={handleRename}
              onGeneratePrompt={megapromptEnabled ? generateMegaprompt : undefined}
            />
          ))}
        </ul>
      )}

      <ConfirmDeleteDialog
        request={deleteRequest}
        busy={deleteBusy}
        onConfirm={(strategy) => {
          if (deleteRequest) void deleteSubtree(deleteRequest.id, strategy);
        }}
        onCancel={() => setDeleteRequest(null)}
      />
    </div>
  );
}
