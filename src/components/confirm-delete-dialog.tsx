"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { formatSubitemCount } from "@/lib/utils";

export type DeleteStrategy = "cascade" | "promote";

export interface DeleteRequest {
  id: string;
  label: string;
  /** Direct sub-entries. */
  childCount: number;
  /** The item itself plus every descendant — the number in "delete all N entries". */
  totalCount: number;
}

interface ConfirmDeleteDialogProps {
  request: DeleteRequest | null;
  busy?: boolean;
  onConfirm: (strategy: DeleteStrategy) => void;
  onCancel: () => void;
}

/**
 * Confirmation for deleting an item that has sub-entries.
 *
 * Built on the native <dialog> element rather than a headless UI library: showModal()
 * provides top-layer rendering, browser-enforced focus containment, an inert
 * background, Escape-to-close and focus restoration — exactly the expensive parts of
 * a11y.md — without adding the project's first Radix dependency for a single dialog
 * at a single call site.
 */
export function ConfirmDeleteDialog({
  request,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDeleteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const open = request !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      // Not React's autoFocus: at first render the dialog is mounted but closed
      // (display: none), so React's focus call lands on nothing. Focusing after
      // showModal() is deterministic — and it starts on the harmless action.
      cancelRef.current?.focus();
    }
    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      // <dialog> defaults to role="dialog"; a destructive choice warrants alertdialog.
      role="alertdialog"
      aria-labelledby="delete-dialog-title"
      aria-describedby="delete-dialog-description"
      data-testid="confirm-delete-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClose={onCancel}
      // Centering a top-layer <dialog> needs `inset-0` + `m-auto`; a horizontal
      // margin like `mx-4` would replace the UA's `margin: auto` and pin it left.
      // The element itself stays transparent and only supplies the gutter, so the
      // visible card can be a plain block inside it.
      className="fixed inset-0 m-auto h-fit w-full max-w-sm bg-transparent p-4 backdrop:bg-foreground/40"
    >
      {request && (
        <div className="rounded-lg border bg-background p-6 text-foreground shadow-lg">
          <h2 id="delete-dialog-title" className="text-base font-semibold">
            Eintrag mit Unterpunkten löschen
          </h2>
          <p id="delete-dialog-description" className="mt-2 text-sm text-muted-foreground">
            „{request.label}“ hat {formatSubitemCount(request.childCount)}. Was soll damit
            passieren?
          </p>

          <div className="mt-6 flex flex-col gap-2">
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => onConfirm("cascade")}
              data-testid="delete-cascade"
            >
              Alle {request.totalCount} Einträge löschen
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => onConfirm("promote")}
              data-testid="delete-promote"
            >
              Nur diesen Eintrag löschen
            </Button>
            <p className="text-xs text-muted-foreground">
              Die Unterpunkte rücken eine Ebene nach oben.
            </p>
            <Button ref={cancelRef} variant="ghost" disabled={busy} onClick={onCancel}>
              Abbrechen
            </Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
