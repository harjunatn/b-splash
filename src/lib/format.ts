import type { Gender, UserRole } from "@/lib/types";

// Indeksnya sama dengan `day_of_week` di database: 0 = Minggu ... 6 = Sabtu.
const DAY_NAMES = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

export function dayName(dayOfWeek: number): string {
  return DAY_NAMES[dayOfWeek] ?? "";
}

/**
 * Jam satu sesi sebagai rentang: "09:00:00" menjadi "09.00–10.00".
 * Database menjamin tiap sesi berlangsung satu jam dan mulai tepat di jam.
 */
export function formatSessionTime(time: string): string {
  const hour = Number(time.split(":")[0]);
  const label = (value: number) => `${String(value % 24).padStart(2, "0")}.00`;
  return `${label(hour)}–${label(hour + 1)}`;
}

export function genderLabel(gender: Gender): string {
  return gender === "male" ? "Laki-laki" : "Perempuan";
}

export function roleLabel(role: UserRole): string {
  switch (role) {
    case "admin":
      return "Admin";
    case "coach":
      return "Coach";
    case "parent":
      return "Orang tua";
  }
}
