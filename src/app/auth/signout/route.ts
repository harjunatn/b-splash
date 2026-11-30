import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Keluar dari akun. Dipanggil lewat form HTML biasa (bukan Server Action),
 * supaya browser memuat dokumen baru setelahnya.
 *
 * Next.js menyimpan sampai tiga halaman terakhir secara tersembunyi untuk
 * navigasi yang cepat. Kalau keluar hanya berpindah halaman di sisi klien,
 * isi halaman akun sebelumnya masih tertinggal di tab itu untuk akun
 * berikutnya. Memuat dokumen baru membuang semuanya.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  // 303: browser membuka /login dengan GET setelah POST ini.
  return NextResponse.redirect(new URL("/login", request.url), 303);
}
