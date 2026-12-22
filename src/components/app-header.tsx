"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import { ClipboardCopy, Settings, LogOut, Moon, Sun, Shield } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { clearAppCaches } from "@/lib/clear-caches";

interface AppHeaderProps {
  user: { name: string; role: string };
}

const iconLinkClass =
  "inline-flex h-10 w-10 items-center justify-center rounded-md text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

export function AppHeader({ user }: AppHeaderProps) {
  const { theme, setTheme } = useTheme();

  return (
    <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <ClipboardCopy className="h-5 w-5" />
          <span className="hidden sm:inline">Infoswap</span>
        </Link>

        <nav className="flex items-center gap-1">
          {user.role === "admin" && (
            <Link href="/admin" className={iconLinkClass} title="Admin">
              <Shield className="h-4 w-4" />
              <span className="sr-only">Admin-Bereich</span>
            </Link>
          )}
          <button
            className={iconLinkClass}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            title={theme === "dark" ? "Helles Design" : "Dunkles Design"}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span className="sr-only">Design wechseln</span>
          </button>
          <Link href="/settings" className={iconLinkClass} title="Einstellungen">
            <Settings className="h-4 w-4" />
            <span className="sr-only">Einstellungen</span>
          </Link>
          <button
            className={iconLinkClass}
            onClick={async () => {
              await clearAppCaches();
              signOut({ callbackUrl: "/login" });
            }}
            title="Abmelden"
          >
            <LogOut className="h-4 w-4" />
            <span className="sr-only">Abmelden</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
