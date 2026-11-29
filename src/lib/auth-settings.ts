import "server-only";
import { cacheLife } from "next/cache";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

/**
 * Mengecek apakah login Google sudah diaktifkan di project Supabase, supaya
 * tombolnya tidak mengarah ke halaman error selama provider belum disiapkan.
 * Hasilnya di-cache beberapa menit; kalau pengecekan gagal, tombol tetap tampil.
 */
export async function isGoogleLoginEnabled(): Promise<boolean> {
  "use cache";
  cacheLife("minutes");

  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabasePublishableKey },
    });
    if (!response.ok) return true;

    const settings: { external?: { google?: boolean } } = await response.json();
    return settings.external?.google === true;
  } catch {
    return true;
  }
}
