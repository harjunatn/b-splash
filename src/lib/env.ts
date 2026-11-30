function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Variabel ${name} belum diisi. Salin .env.local.example menjadi .env.local lalu isi nilainya.`,
    );
  }
  return value;
}

// Ditulis sebagai process.env.NEXT_PUBLIC_* secara utuh supaya ikut tertanam di bundle browser.
export const supabaseUrl = required(
  "NEXT_PUBLIC_SUPABASE_URL",
  process.env.NEXT_PUBLIC_SUPABASE_URL,
);

/**
 * Nomor WhatsApp admin dalam format internasional tanpa tanda plus. Opsional:
 * tanpa ini, tombol "Kabari admin" membuka WhatsApp tanpa penerima.
 */
export const adminWhatsApp =
  (process.env.NEXT_PUBLIC_ADMIN_WHATSAPP ?? "").replace(/[^\d]/g, "") || null;

export const supabasePublishableKey = required(
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
