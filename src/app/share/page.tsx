"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

export default function ShareTargetPage() {
  const router = useRouter();
  const [processing, setProcessing] = useState(true);

  useEffect(() => {
    async function handleShare() {
      try {
        // Parse URL params for text/url shares (GET fallback)
        const params = new URLSearchParams(window.location.search);
        const title = params.get("title") ?? "";
        const text = params.get("text") ?? "";
        const url = params.get("url") ?? "";

        const sharedText = [title, text, url].filter(Boolean).join("\n");

        if (sharedText) {
          const res = await apiFetch("/api/items", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content: sharedText }),
          });

          if (!res.ok) {
            const data = await res.json();
            toast.error(data.error ?? "Teilen fehlgeschlagen.");
          } else {
            toast.success("Geteilter Inhalt gespeichert!");
          }
        }
      } catch {
        toast.error("Teilen fehlgeschlagen. Bitte erneut versuchen.");
      } finally {
        setProcessing(false);
        router.replace("/");
      }
    }

    handleShare();
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center">
      {processing && (
        <div className="flex items-center gap-3 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Geteilten Inhalt speichern...</span>
        </div>
      )}
    </div>
  );
}
