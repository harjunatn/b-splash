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

export const supabasePublishableKey = required(
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
