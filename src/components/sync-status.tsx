"use client";

import type { SyncStatus } from "@/hooks/use-clipboard-sync";

interface SyncStatusProps {
  status: SyncStatus;
}

export function SyncStatusIndicator({ status }: SyncStatusProps) {
  if (status === "disconnected") return null;

  return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
      <span
        className={`h-2 w-2 rounded-full ${
          status === "connected"
            ? "bg-green-500 motion-safe:animate-pulse"
            : "bg-muted-foreground animate-pulse"
        }`}
      />
      <span>{status === "connected" ? "Live" : "Verbinde..."}</span>
    </div>
  );
}
