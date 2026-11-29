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

/** "08:00:00" menjadi "08.00". */
export function formatTime(time: string): string {
  const [hours = "00", minutes = "00"] = time.split(":");
  return `${hours}.${minutes}`;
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
