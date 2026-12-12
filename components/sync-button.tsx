"use client";

import { useActionState } from "react";
import { RefreshCw } from "lucide-react";

import { syncNotionAction, type SyncState } from "@/app/actions";
import { Button } from "@/components/ui/button";

export function SyncNotionButton({ label = "Sync now" }: { label?: string }) {
  const [state, action, pending] = useActionState<SyncState>(
    syncNotionAction,
    null,
  );

  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <Button type="submit" size="sm" disabled={pending}>
        <RefreshCw className={pending ? "animate-spin" : undefined} />
        {pending ? "Syncing…" : label}
      </Button>
      <p aria-live="polite" className="text-xs">
        {state?.error ? (
          <span className="text-destructive">{state.error}</span>
        ) : state?.message ? (
          <span className="text-muted-foreground">{state.message}</span>
        ) : null}
      </p>
    </form>
  );
}
