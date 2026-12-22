import { redirect } from "next/navigation";
import { getAuthUser } from "@/lib/auth-utils";
import { AppHeader } from "@/components/app-header";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Not `auth()`: the raw session would still describe a deleted account, and would
  // still claim the role the token was minted with. getAuthUser re-checks both
  // against the database, so a revoked session lands on /login instead of rendering
  // a header with a stale Admin link.
  const user = await getAuthUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader user={user} />
      <main className="flex-1">{children}</main>
    </div>
  );
}
