"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { Upload, X, CheckCircle2, AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Item } from "@/types/clipboard";

interface FileDropZoneProps {
  onFileUploaded: (item: Item) => void;
  /** Upload into this item as a sub-entry. Omit for a root-level upload. */
  parentId?: string;
}

type UploadStatus = "queued" | "uploading" | "success" | "error";

interface UploadEntry {
  id: string;
  file: File;
  status: UploadStatus;
  progress: number;
  error?: string;
}

const MAX_CONCURRENT = 3;

function uploadFileWithProgress(
  file: File,
  parentId: string | undefined,
  onProgress: (percent: number) => void
): Promise<Item> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append("file", file);
    if (parentId) formData.append("parentId", parentId);

    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    });

    xhr.addEventListener("load", () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data.data);
        } else {
          reject(new Error(data.error ?? "Upload fehlgeschlagen"));
        }
      } catch {
        reject(new Error("Ungültige Server-Antwort"));
      }
    });

    xhr.addEventListener("error", () => reject(new Error("Netzwerkfehler")));
    xhr.addEventListener("abort", () => reject(new Error("Upload abgebrochen")));

    xhr.open("POST", "/api/items/upload");
    xhr.send(formData);
  });
}

export function FileDropZone({ onFileUploaded, parentId }: FileDropZoneProps) {
  const [dragOver, setDragOver] = useState(false);
  const [queue, setQueue] = useState<UploadEntry[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const activeUploads = useRef(0);

  /**
   * Ids whose upload has already been kicked off.
   *
   * The queue state alone cannot carry this: marking an entry "uploading" is itself a
   * state update, so a second pass over the same snapshot would still see "queued"
   * and start the file twice. This ref is the idempotency guard.
   */
  const startedIds = useRef<Set<string>>(new Set());

  const processQueue = useCallback(
    (currentQueue: UploadEntry[]) => {
      const queued = currentQueue.filter(
        (e) => e.status === "queued" && !startedIds.current.has(e.id)
      );
      const toStart = queued.slice(0, MAX_CONCURRENT - activeUploads.current);

      for (const entry of toStart) {
        activeUploads.current++;
        startedIds.current.add(entry.id);

        setQueue((prev) =>
          prev.map((e) => (e.id === entry.id ? { ...e, status: "uploading" as const } : e))
        );

        uploadFileWithProgress(entry.file, parentId, (percent) => {
          setQueue((prev) =>
            prev.map((e) => (e.id === entry.id ? { ...e, progress: percent } : e))
          );
        })
          .then((item) => {
            activeUploads.current--;
            setQueue((prev) =>
              prev.map((e) =>
                e.id === entry.id ? { ...e, status: "success" as const, progress: 100 } : e
              )
            );
            onFileUploaded(item);

            // Remove success entries after 2s
            setTimeout(() => {
              startedIds.current.delete(entry.id);
              setQueue((prev) => prev.filter((e) => e.id !== entry.id));
            }, 2000);
          })
          .catch((err: Error) => {
            activeUploads.current--;
            setQueue((prev) =>
              prev.map((e) =>
                e.id === entry.id
                  ? { ...e, status: "error" as const, error: err.message }
                  : e
              )
            );
          });
      }
    },
    [onFileUploaded, parentId]
  );

  // Drives the queue. Every status change re-runs this, which starts the next file
  // as soon as a slot frees up — no scheduling side effects inside state updaters.
  useEffect(() => {
    processQueue(queue);
  }, [queue, processQueue]);

  const addFiles = useCallback((files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    const newEntries: UploadEntry[] = fileArray.map((file, i) => ({
      id: `${Date.now()}-${i}-${file.name}`,
      file,
      status: "queued" as const,
      progress: 0,
    }));

    // Pure updater — the effect above picks the new entries up.
    setQueue((prev) => [...prev, ...newEntries]);
  }, []);

  function handleRetry(entryId: string) {
    startedIds.current.delete(entryId);
    setQueue((prev) =>
      prev.map((e) =>
        e.id === entryId ? { ...e, status: "queued" as const, progress: 0, error: undefined } : e
      )
    );
  }

  function handleDismiss(entryId: string) {
    startedIds.current.delete(entryId);
    setQueue((prev) => prev.filter((e) => e.id !== entryId));
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(true);
  }

  function handleDragLeave() {
    setDragOver(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    addFiles(e.dataTransfer.files);
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files) addFiles(e.target.files);
    e.target.value = "";
  }

  const hasActiveUploads = queue.some((e) => e.status === "uploading" || e.status === "queued");

  return (
    <div data-testid="file-drop-zone">
      <input
        ref={inputRef}
        type="file"
        multiple
        onChange={handleFileSelect}
        className="hidden"
        aria-label="Dateien auswählen"
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={hasActiveUploads}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`inline-flex cursor-pointer items-center gap-2 rounded-md border-2 border-dashed px-3 py-2 text-sm transition-colors hover:border-primary/50 hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 ${
          dragOver
            ? "border-primary bg-primary/10 text-primary"
            : "border-muted-foreground/25 text-muted-foreground"
        }`}
      >
        <Upload className="h-4 w-4" />
        {dragOver ? "Loslassen" : "Dateien hochladen oder hierher ziehen"}
      </button>

      {/* Upload Queue */}
      {queue.length > 0 && (
        <div className="mt-3 space-y-2" role="log" aria-label="Upload-Fortschritt" data-testid="upload-queue">
          {queue.map((entry) => (
            <div
              key={entry.id}
              className={`flex items-center gap-3 rounded-md border px-3 py-2 text-sm ${
                entry.status === "error" ? "border-destructive/30 bg-destructive/5" : "bg-muted/30"
              }`}
            >
              <span className="min-w-0 flex-1 truncate">{entry.file.name}</span>

              {entry.status === "uploading" && (
                <div className="flex items-center gap-2">
                  <div className="h-2 w-24 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-300 ease-out"
                      style={{ width: `${entry.progress}%` }}
                      role="progressbar"
                      aria-valuenow={entry.progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${entry.file.name} Upload-Fortschritt`}
                    />
                  </div>
                  <span className="w-10 text-right text-xs text-muted-foreground">
                    {entry.progress}%
                  </span>
                </div>
              )}

              {entry.status === "queued" && (
                <span className="text-xs text-muted-foreground">Wartend...</span>
              )}

              {entry.status === "success" && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
              )}

              {entry.status === "error" && (
                <div className="flex items-center gap-1">
                  <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
                  <span className="text-xs text-destructive">{entry.error}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => handleRetry(entry.id)}
                    title="Erneut versuchen"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => handleDismiss(entry.id)}
                    title="Entfernen"
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
