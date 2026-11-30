import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

// Halaman yang boleh dibuka tanpa login.
function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    // Link pendaftaran murid baru dibagikan ke calon orang tua murid.
    pathname === "/daftar" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/invite/")
  );
}

/**
 * Menyegarkan sesi Supabase di tiap request dan mengarahkan pengunjung yang
 * belum login ke halaman login. Ini hanya pengecekan awal: pemeriksaan peran
 * yang sebenarnya ada di tiap halaman dan di RLS database.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    supabaseUrl,
    supabasePublishableKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          // Respons yang membawa cookie sesi tidak boleh di-cache CDN.
          Object.entries(headers).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // Jangan taruh kode lain di antara pembuatan klien dan getClaims():
  // pemanggilan inilah yang menyegarkan token yang hampir kedaluwarsa.
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims);

  const { pathname, search } = request.nextUrl;
  if (!isSignedIn && !isPublicPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }

    const redirectResponse = NextResponse.redirect(loginUrl);
    response.cookies
      .getAll()
      .forEach((cookie) => redirectResponse.cookies.set(cookie));
    return redirectResponse;
  }

  return response;
}
