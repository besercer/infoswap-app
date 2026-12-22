"use client";

import { useState, useEffect } from "react";
import { apiFetch } from "@/lib/api-client";

interface StorageBarProps {
  refreshTrigger: number;
}

function formatMB(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function StorageBar({ refreshTrigger }: StorageBarProps) {
  const [used, setUsed] = useState<number | null>(null);
  const [quota, setQuota] = useState<number | null>(null);

  useEffect(() => {
    apiFetch("/api/settings/profile")
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        setUsed(data.data.storageUsed);
        setQuota(data.data.storageQuota);
      })
      .catch(() => {
        // Silently fail — storage bar just won't show
      });
  }, [refreshTrigger]);

  if (used === null || quota === null) return null;

  const percent = Math.min((used / quota) * 100, 100);
  const barColor =
    percent > 95 ? "bg-red-500" : percent > 80 ? "bg-orange-500" : "bg-primary";

  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <div className="h-2 w-20 overflow-hidden rounded-full bg-secondary">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${percent}%` }}
          role="progressbar"
          aria-valuenow={Math.round(percent)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Speicherverbrauch"
        />
      </div>
      <span>{formatMB(used)} / {formatMB(quota)}</span>
    </div>
  );
}
