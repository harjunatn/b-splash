import type { UserRole } from "@/lib/types";

/** Halaman awal tiap peran. Akun tanpa peran menunggu undangan. */
export function homeFor(role: UserRole | null): string {
  switch (role) {
    case "admin":
      return "/admin";
    case "coach":
      return "/coach";
    case "parent":
      return "/";
    default:
      return "/menunggu";
  }
}

/**
 * Menyaring tujuan redirect setelah login. Hanya path di dalam aplikasi yang
 * diterima, supaya parameter `next` tidak bisa dipakai mengarahkan ke situs lain.
 */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("\\") || /[\u0000-\u001f]/.test(value)) return null;
  if (value.startsWith("/login") || value.startsWith("/auth/")) return null;
  return value;
}
