import "server-only";

/**
 * Akun demo dari supabase/seeds/demo_access.sql. Password-nya hanya ada di
 * server (DEMO_LOGIN_PASSWORD), tidak pernah dikirim ke browser.
 */
export const DEMO_ACCOUNTS = [
  {
    key: "admin",
    label: "Admin",
    description: "Staf B-Splash",
    email: "demo-admin@bsplash.test",
  },
  {
    key: "coach",
    label: "Coach",
    description: "Coach Aisyah",
    email: "demo-coach@bsplash.test",
  },
  {
    key: "parent",
    label: "Orang tua",
    description: "Ibu Rina, dua anak",
    email: "demo-ortu@bsplash.test",
  },
  {
    key: "new",
    label: "Akun baru",
    description: "Belum punya peran",
    email: "demo-baru@bsplash.test",
  },
] as const;

export function isDemoLoginEnabled(): boolean {
  return (
    process.env.DEMO_LOGIN_ENABLED === "true" &&
    Boolean(process.env.DEMO_LOGIN_PASSWORD)
  );
}
