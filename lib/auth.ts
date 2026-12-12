import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

/** Returns the signed-in user's Supabase client and claims, or sends them to login. */
export async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) {
    redirect("/auth/login");
  }
  return { supabase, claims };
}

/**
 * Source tokens (Notion, ...) are server-wide secrets, so only the owner may
 * trigger a sync. Fails closed when OWNER_EMAIL is not configured.
 */
export function isOwner(email: unknown): boolean {
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase();
  return Boolean(owner) && typeof email === "string" && email.toLowerCase() === owner;
}
