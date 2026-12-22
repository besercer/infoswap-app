"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { apiFetch } from "@/lib/api-client";
import {
  MEGAPROMPT_TARGETS,
  MEGAPROMPT_TARGET_LABELS,
  isMegapromptTarget,
  type MegapromptTarget,
} from "@/lib/megaprompt/targets";

interface MegapromptSettingsProps {
  initialTarget: string;
  initialReasoning: boolean;
}

/** Which AI the "Megaprompt erstellen" button writes its prompt for. */
export function MegapromptSettings({ initialTarget, initialReasoning }: MegapromptSettingsProps) {
  const [target, setTarget] = useState<MegapromptTarget>(
    isMegapromptTarget(initialTarget) ? initialTarget : "claude"
  );
  const [reasoning, setReasoning] = useState(initialReasoning);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch("/api/settings/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ megapromptTarget: target, megapromptReasoning: reasoning }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast.success("Megaprompt-Einstellungen gespeichert");
    } catch {
      toast.error("Einstellungen konnten nicht gespeichert werden. Versuche es erneut.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Megaprompt</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-sm text-muted-foreground">
            „Megaprompt erstellen&ldquo; an einem Eintrag baut aus ihm und seinen Unterpunkten einen
            Prompt für die hier gewählte KI. Der Text wird dafür an OpenAI geschickt —{" "}
            <Link href="/datenschutz" className="underline underline-offset-4">
              Details im Datenschutz
            </Link>
            .
          </p>
          <div className="space-y-2">
            <label htmlFor="megapromptTarget" className="text-sm font-medium">
              Prompt ist gedacht für
            </label>
            <select
              id="megapromptTarget"
              value={target}
              onChange={(e) => {
                if (isMegapromptTarget(e.target.value)) setTarget(e.target.value);
              }}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {MEGAPROMPT_TARGETS.map((value) => (
                <option key={value} value={value}>
                  {MEGAPROMPT_TARGET_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-start gap-3">
            <input
              id="megapromptReasoning"
              type="checkbox"
              checked={reasoning}
              onChange={(e) => setReasoning(e.target.checked)}
              aria-describedby="megapromptReasoningHint"
              className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
            />
            <div>
              <label htmlFor="megapromptReasoning" className="text-sm font-medium">
                Modell mit Reasoning
              </label>
              <p id="megapromptReasoningHint" className="text-sm text-muted-foreground">
                Dann wird der Prompt kürzer und ohne Schritt-für-Schritt-Anweisungen, weil das
                Modell selbst schrittweise denkt.
              </p>
            </div>
          </div>
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Einstellungen speichern"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
