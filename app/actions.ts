"use server";

import { revalidatePath } from "next/cache";

import { isOwner, requireUser } from "@/lib/auth";
import { syncNotion } from "@/lib/notion/sync";

export type SyncState = { error?: string; message?: string } | null;

export async function syncNotionAction(): Promise<SyncState> {
  const { supabase, claims } = await requireUser();
  if (!isOwner(claims.email)) {
    return { error: "Only the owner (OWNER_EMAIL) can sync sources." };
  }
  const token = process.env.NOTION_TOKEN;
  if (!token) {
    return { error: "NOTION_TOKEN is not set." };
  }
  try {
    const count = await syncNotion(supabase, token);
    revalidatePath("/archive");
    return { message: `Synced ${count} items.` };
  } catch (err) {
    revalidatePath("/archive");
    return {
      error: err instanceof Error ? err.message : "Notion sync failed.",
    };
  }
}
