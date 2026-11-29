"use server";

import { redirect } from "next/navigation";
import { DEMO_ACCOUNTS, isDemoLoginEnabled } from "@/lib/demo";
import { inviteErrorCode } from "@/lib/messages";
import { homeFor, safeNextPath } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/** Login sebagai salah satu akun demo. Hanya aktif kalau diizinkan lewat env. */
export async function demoLogin(formData: FormData) {
  if (!isDemoLoginEnabled()) redirect("/login?error=demo_disabled");

  const account = DEMO_ACCOUNTS.find((a) => a.key === formData.get("account"));
  const password = process.env.DEMO_LOGIN_PASSWORD;
  if (!account || !password) redirect("/login?error=demo_failed");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: account.email,
    password,
  });
  if (error || !data.user) redirect("/login?error=demo_failed");

  const next = safeNextPath(formData.get("next"));
  if (next) redirect(next);

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();
  redirect(homeFor(profile?.role ?? null));
}

/** Menerima undangan untuk akun yang sedang login. */
export async function acceptInvite(formData: FormData) {
  const token = formData.get("token");
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{8,128}$/.test(token)) {
    redirect("/login");
  }

  const supabase = await createClient();
  const { data: role, error } = await supabase.rpc("claim_invite", {
    p_token: token,
  });

  if (error) {
    redirect(`/invite/${token}?error=${inviteErrorCode(error.message)}`);
  }
  redirect(homeFor(role));
}
