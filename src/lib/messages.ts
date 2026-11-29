const LOGIN_ERRORS: Record<string, string> = {
  oauth: "Login Google gagal. Coba lagi.",
  demo_failed:
    "Login demo gagal. Pastikan akun demo sudah dibuat dengan npm run db:seed.",
  demo_disabled: "Login demo tidak aktif.",
};

const INVITE_ERRORS: Record<string, string> = {
  invite_not_found: "Undangan tidak ditemukan.",
  invite_already_claimed: "Undangan ini sudah dipakai akun lain.",
  invite_expired: "Undangan sudah kedaluwarsa. Minta admin mengirim yang baru.",
  role_conflict:
    "Akun ini sudah punya peran lain. Keluar dulu, lalu masuk dengan akun yang berbeda.",
  coach_already_linked: "Data coach ini sudah terhubung ke akun lain.",
  not_authenticated: "Kamu perlu masuk dulu sebelum menerima undangan.",
};

export function loginErrorMessage(code: unknown): string | null {
  if (typeof code !== "string" || !code) return null;
  return LOGIN_ERRORS[code] ?? "Terjadi kesalahan saat masuk. Coba lagi.";
}

export function inviteErrorMessage(code: unknown): string | null {
  if (typeof code !== "string" || !code) return null;
  return INVITE_ERRORS[code] ?? "Undangan tidak bisa diterima. Coba lagi.";
}

/** Kode error dari fungsi database yang dikenali halaman undangan. */
export function inviteErrorCode(message: string | undefined): string {
  const code = message?.trim() ?? "";
  return code in INVITE_ERRORS ? code : "unknown";
}
