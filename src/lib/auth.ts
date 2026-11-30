import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { homeFor } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

export type CurrentUser = {
  id: string;
  email: string | null;
  fullName: string;
  role: UserRole | null;
};

/**
 * Akun yang sedang login beserta perannya, atau null kalau belum login.
 *
 * Membaca cookie, jadi hanya boleh dipanggil dari komponen yang berada di dalam
 * <Suspense>. `cache` membuat beberapa pemanggilan dalam satu request hanya
 * membaca sesi dan profil sekali.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return null;

  const { sub, email } = data.claims;
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", sub)
    .maybeSingle();

  return {
    id: sub,
    email: typeof email === "string" ? email : null,
    fullName: profile?.full_name ?? "",
    role: profile?.role ?? null,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * Memastikan akun yang login punya peran tertentu. Kalau tidak, pengunjung
 * dialihkan ke halaman awal perannya sendiri.
 *
 * Ini menjaga tampilan. Data tetap dijaga RLS di database.
 */
export async function requireRole(role: UserRole): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== role) redirect(homeFor(user.role));
  return user;
}

/** Memastikan akun yang login adalah coach atau admin. */
export async function requireStaff(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "admin" && user.role !== "coach") {
    redirect(homeFor(user.role));
  }
  return user;
}
