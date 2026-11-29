import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Database } from "@/lib/database.types";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

/**
 * Klien Supabase untuk Server Component, Server Action, dan Route Handler.
 * Buat klien baru di tiap request; jangan disimpan di variabel global.
 */
export async function createClient() {
  // Klien auth membaca jam (kedaluwarsa token) dan sesi yang sedang berjalan,
  // jadi semua yang memakainya harus dirender saat request, bukan di-prerender.
  await connection();
  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Component tidak bisa menulis cookie. Aman diabaikan karena
          // sesi disegarkan oleh proxy sebelum halaman dirender.
        }
      },
    },
  });
}
