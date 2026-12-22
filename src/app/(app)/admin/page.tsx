"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Loader2, Users, ClipboardCopy, HardDrive, Activity } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { formatBytes } from "@/lib/utils";
import { apiFetch } from "@/lib/api-client";

interface Stats {
  userCount: number;
  itemCount: number;
  totalStorageUsed: number;
  activeUsersLast7Days: number;
}

interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  role: string;
  storageQuota: number;
  storageUsed: number;
  itemCount: number;
  createdAt: string;
  lastActiveAt: string;
}

export default function AdminPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch("/api/admin/stats").then((r) => r.json()),
      apiFetch("/api/admin/users").then((r) => r.json()),
    ])
      .then(([statsData, usersData]) => {
        setStats(statsData.data);
        setUsers(usersData.data);
      })
      .catch(() => toast.error("Admin-Daten konnten nicht geladen werden."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <h1 className="text-2xl font-bold">Admin-Dashboard</h1>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard icon={<Users className="h-5 w-5" />} label="Benutzer" value={stats.userCount} />
          <StatCard icon={<ClipboardCopy className="h-5 w-5" />} label="Einträge" value={stats.itemCount} />
          <StatCard icon={<HardDrive className="h-5 w-5" />} label="Speicher" value={formatBytes(stats.totalStorageUsed)} />
          <StatCard icon={<Activity className="h-5 w-5" />} label="Aktiv (7 Tage)" value={stats.activeUsersLast7Days} />
        </div>
      )}

      {/* Users Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Benutzer</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="pb-2 font-medium">Name</th>
                  <th className="pb-2 font-medium">E-Mail</th>
                  <th className="pb-2 font-medium">Rolle</th>
                  <th className="pb-2 font-medium text-right">Einträge</th>
                  <th className="pb-2 font-medium text-right">Speicher</th>
                  <th className="pb-2 font-medium text-right">Zuletzt aktiv</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="border-b last:border-0">
                    <td className="py-2">{user.displayName}</td>
                    <td className="py-2 text-muted-foreground">{user.email}</td>
                    <td className="py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          user.role === "admin"
                            ? "bg-primary/10 text-primary"
                            : "bg-secondary text-secondary-foreground"
                        }`}
                      >
                        {user.role}
                      </span>
                    </td>
                    <td className="py-2 text-right font-variant-numeric tabular-nums">{user.itemCount}</td>
                    <td className="py-2 text-right font-variant-numeric tabular-nums">
                      {formatBytes(user.storageUsed)}
                    </td>
                    <td className="py-2 text-right text-muted-foreground">
                      {new Date(user.lastActiveAt).toLocaleDateString("de-DE")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className="rounded-md bg-primary/10 p-2 text-primary">{icon}</div>
        <div>
          <p className="text-2xl font-bold tabular-nums">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}
