import { createClient } from "@/lib/supabase/server";
import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

/** Only same-site paths, so a crafted link can't bounce users to another site. */
function safeNext(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

function fail(message: string): never {
  redirect(`/auth/error?error=${encodeURIComponent(message)}`);
}

// Handles both email link styles: the default Supabase templates send back a
// PKCE `code`; customised templates can send `token_hash` + `type` instead.
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNext(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) fail(error.message);
    redirect(next);
  }

  if (token_hash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });
    if (error) fail(error.message);
    redirect(next);
  }

  fail(searchParams.get("error_description") ?? "No token hash or type");
}
