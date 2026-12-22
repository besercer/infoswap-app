"use client";

import { useState } from "react";
import {
  FileText,
  ImageIcon,
  Film,
  File,
  FileCode,
  FileArchive,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";

interface FilePreviewProps {
  itemId: string;
  mimeType: string | null | undefined;
  fileName: string | null | undefined;
}

function getFallbackIcon(mimeType: string | null | undefined) {
  if (!mimeType) return <File className="h-10 w-10 text-muted-foreground" />;
  if (mimeType.startsWith("image/svg")) return <FileCode className="h-10 w-10 text-muted-foreground" />;
  if (mimeType.startsWith("image/")) return <ImageIcon className="h-10 w-10 text-muted-foreground" />;
  if (mimeType.startsWith("video/")) return <Film className="h-10 w-10 text-muted-foreground" />;
  if (mimeType === "application/zip") return <FileArchive className="h-10 w-10 text-muted-foreground" />;
  if (mimeType.startsWith("text/") || mimeType === "application/json")
    return <FileText className="h-10 w-10 text-muted-foreground" />;
  return <FileText className="h-10 w-10 text-muted-foreground" />;
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif"];
const TEXT_TYPES = ["text/plain", "text/csv", "text/markdown", "application/json"];

export function FilePreview({ itemId, mimeType, fileName }: FilePreviewProps) {
  const isImage = mimeType ? IMAGE_TYPES.includes(mimeType) : false;
  const isSvg = mimeType === "image/svg+xml";
  const isText = mimeType ? TEXT_TYPES.includes(mimeType) : false;

  if (isImage || isSvg) {
    return <ImageThumbnail itemId={itemId} fileName={fileName} />;
  }

  if (isText) {
    return <TextPreview itemId={itemId} />;
  }

  return getFallbackIcon(mimeType);
}

function ImageThumbnail({ itemId, fileName }: { itemId: string; fileName: string | null | undefined }) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  if (error) {
    return <ImageIcon className="h-10 w-10 text-muted-foreground" />;
  }

  return (
    <div className="relative h-24 w-32 shrink-0 overflow-hidden rounded-md bg-muted">
      {!loaded && (
        <div className="absolute inset-0 animate-pulse bg-muted" />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- Thumbnail from API endpoint, already optimized (WebP, max 400px) */}
      <img
        src={`/api/items/${itemId}/thumbnail`}
        alt={fileName ?? "Bild-Vorschau"}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => setError(true)}
        className={`h-full w-full object-cover transition-opacity duration-200 ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
}

function TextPreview({ itemId }: { itemId: string }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  if (!loaded) {
    // Lazy fetch on first render
    apiFetch(`/api/items/${itemId}/thumbnail`)
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        setPreview(data.preview);
        setLoaded(true);
      })
      .catch(() => {
        setLoaded(true);
        setPreview(null);
      });

    return (
      <div className="h-16 w-full animate-pulse rounded-md bg-muted" />
    );
  }

  if (!preview) {
    return <FileText className="h-10 w-10 text-muted-foreground" />;
  }

  return (
    <pre className="mt-1 line-clamp-3 rounded-md bg-muted/50 p-2 font-mono text-xs text-muted-foreground">
      {preview}
    </pre>
  );
}
