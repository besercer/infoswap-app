"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

const STORAGE_KEY = "infoswap-auto-copy";

export function getAutoCopyEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(STORAGE_KEY) === "true";
}

export function setAutoCopyEnabled(enabled: boolean): void {
  localStorage.setItem(STORAGE_KEY, String(enabled));
}

/**
 * Auto-copies the newest text item to clipboard on mount (if enabled).
 * Also auto-copies when SSE delivers a new text item.
 */
export function useAutoCopy(items: Array<{ type: string; content?: string }>) {
  const hasCopiedOnMount = useRef(false);
  const previousCount = useRef(items.length);

  // Auto-copy newest item on first load
  useEffect(() => {
    if (hasCopiedOnMount.current) return;
    if (!getAutoCopyEnabled()) return;
    if (items.length === 0) return;

    const newest = items[0];
    if (newest.type === "TEXT" && newest.content) {
      navigator.clipboard.writeText(newest.content).then(() => {
        toast.info("Neuester Eintrag in Zwischenablage kopiert");
      }).catch(() => {
        // Clipboard access denied — silently ignore
      });
      hasCopiedOnMount.current = true;
    }
  }, [items]);

  // Auto-copy when new text item arrives via SSE
  useEffect(() => {
    if (!getAutoCopyEnabled()) return;
    if (items.length <= previousCount.current) {
      previousCount.current = items.length;
      return;
    }

    previousCount.current = items.length;
    const newest = items[0];
    if (newest?.type === "TEXT" && newest.content) {
      navigator.clipboard.writeText(newest.content).catch(() => {
        // Clipboard access denied
      });
    }
  }, [items]);
}
