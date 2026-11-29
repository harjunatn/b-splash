import { NextResponse, type NextRequest } from "next/server";
import { homeFor, safeNextPath } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

/**
 * Tujuan redirect setelah login Google. Supabase mengirim `code` yang ditukar
 * dengan sesi, lalu pengunjung diteruskan ke halaman tujuan atau ke halaman
 * awal perannya.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=oauth", origin));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    return NextResponse.redirect(new URL("/login?error=oauth", origin));
  }

  const next = safeNextPath(searchParams.get("next"));
  if (next) {
    return NextResponse.redirect(new URL(next, origin));
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  return NextResponse.redirect(new URL(homeFor(profile?.role ?? null), origin));
}
