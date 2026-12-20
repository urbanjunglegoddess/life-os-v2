import Link from "next/link";
import { Suspense } from "react";

import { LogoutButton } from "@/components/logout-button";
import { NotionPanel } from "@/components/notion-panel";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { requireUser } from "@/lib/auth";

async function Dashboard() {
  const { supabase, claims } = await requireUser();

  return (
    <>
      <header className="border-b">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-5">
          <span className="font-semibold">Life OS</span>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-muted-foreground sm:inline">
              {String(claims.email ?? "")}
            </span>
            <ThemeSwitcher />
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 p-5 py-8">
        <Link href="/">← Back to Today</Link>
        <NotionPanel supabase={supabase} />
      </main>
    </>
  );
}

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <Suspense
        fallback={
          <p className="p-8 text-center text-sm text-muted-foreground">
            Loading…
          </p>
        }
      >
        <Dashboard />
      </Suspense>
    </div>
  );
}
