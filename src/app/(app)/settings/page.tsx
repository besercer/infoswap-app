"use client";

import { useState, useEffect } from "react";
import { signOut } from "next-auth/react";
import { toast } from "sonner";
import { Loader2, Download, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { formatBytes } from "@/lib/utils";
import { apiFetch } from "@/lib/api-client";
import { clearAppCaches } from "@/lib/clear-caches";
import { MegapromptSettings } from "@/components/megaprompt-settings";

interface Profile {
  id: string;
  email: string;
  displayName: string;
  role: string;
  storageQuota: number;
  storageUsed: number;
  itemCount: number;
  createdAt: string;
  megapromptEnabled: boolean;
  megapromptTarget: string;
  megapromptReasoning: boolean;
}

export default function SettingsPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");

  useEffect(() => {
    apiFetch("/api/settings/profile")
      .then((r) => r.json())
      .then((d) => {
        setProfile(d.data);
        setDisplayName(d.data.displayName);
      })
      .catch(() => toast.error("Profil konnte nicht geladen werden."));
  }, []);

  async function handleUpdateProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch("/api/settings/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName }),
      });
      if (!res.ok) throw new Error();
      toast.success("Profil aktualisiert!");
    } catch {
      toast.error("Aktualisierung fehlgeschlagen.");
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setChangingPassword(true);
    try {
      const res = await apiFetch("/api/settings/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error ?? "Passwort konnte nicht geändert werden.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      // The server invalidated every token for this account, this tab's included.
      // Staying on the page would only produce 401s on the next request.
      toast.success("Passwort geändert. Du wirst auf allen Geräten abgemeldet.");
      await clearAppCaches();
      await signOut({ callbackUrl: "/login" });
      return;
    } catch {
      toast.error("Verbindung zum Server fehlgeschlagen.");
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setDeleting(true);
    try {
      const res = await apiFetch("/api/settings/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: deletePassword }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error ?? "Account konnte nicht gelöscht werden.");
        setDeleting(false);
        return;
      }
      toast.success("Account gelöscht.");
      await clearAppCaches();
      signOut({ callbackUrl: "/login" });
    } catch {
      toast.error("Verbindung zum Server fehlgeschlagen.");
      setDeleting(false);
    }
  }

  function cancelDelete() {
    setConfirmDelete(false);
    setDeletePassword("");
  }

  if (!profile) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const usagePercent = Math.round((profile.storageUsed / profile.storageQuota) * 100);

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6">
      <h1 className="text-2xl font-bold">Einstellungen</h1>

      {/* Storage Info */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Speicherplatz</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex justify-between text-sm">
            <span>{formatBytes(profile.storageUsed)} von {formatBytes(profile.storageQuota)} belegt</span>
            <span>{profile.itemCount} Einträge</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${Math.min(usagePercent, 100)}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Profile */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Profil</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpdateProfile} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="email" className="text-sm font-medium">E-Mail</label>
              <Input id="email" value={profile.email} disabled />
            </div>
            <div className="space-y-2">
              <label htmlFor="displayName" className="text-sm font-medium">Anzeigename</label>
              <Input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                minLength={2}
                maxLength={50}
              />
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Änderungen speichern"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {profile.megapromptEnabled && (
        <MegapromptSettings
          initialTarget={profile.megapromptTarget}
          initialReasoning={profile.megapromptReasoning}
        />
      )}

      {/* Password */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Passwort ändern</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="currentPassword" className="text-sm font-medium">Aktuelles Passwort</label>
              <Input
                id="currentPassword"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="newPassword" className="text-sm font-medium">Neues Passwort</label>
              <Input
                id="newPassword"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
              />
            </div>
            <Button type="submit" disabled={changingPassword}>
              {changingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : "Passwort ändern"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Data Export & Account Deletion */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Daten & Account</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Daten exportieren</p>
              <p className="text-sm text-muted-foreground">
                Alle Texteinträge als JSON herunterladen.
              </p>
            </div>
            <a
              href="/api/settings/export"
              download
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border border-input bg-background px-4 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <Download className="h-4 w-4" /> Export
            </a>
          </div>
          <hr />
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium text-destructive">Account löschen</p>
                <p className="text-sm text-muted-foreground">
                  Alle Daten werden unwiderruflich gelöscht.
                </p>
              </div>
              {!confirmDelete && (
                <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
                  <Trash2 className="h-4 w-4" /> Account löschen
                </Button>
              )}
            </div>

            {confirmDelete && (
              <form onSubmit={handleDeleteAccount} className="space-y-3">
                <div className="space-y-2">
                  <label htmlFor="deletePassword" className="text-sm font-medium">
                    Passwort zur Bestätigung
                  </label>
                  <Input
                    id="deletePassword"
                    type="password"
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    required
                    aria-describedby="deletePasswordHint"
                  />
                  <p id="deletePasswordHint" className="text-sm text-muted-foreground">
                    Zur Sicherheit brauchen wir dein Passwort — danach sind alle Einträge und
                    Dateien endgültig weg.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={cancelDelete}>
                    Abbrechen
                  </Button>
                  <Button type="submit" variant="destructive" disabled={deleting || !deletePassword}>
                    {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Endgültig löschen"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
