import type { Database } from "@/lib/database.types";
import { dayName, formatSessionTime, genderLabel } from "@/lib/format";
import type { Gender } from "@/lib/types";

export type RegistrationStatus =
  Database["public"]["Enums"]["registration_status"];

export const REGISTRATION_FILES_BUCKET = "registration-files";

/** Pilihan "Kelompok umur", sama dengan form pendaftaran B-Splash. */
export const AGE_GROUPS = [
  "A (PG, TK)",
  "B (SD kelas 1, 2)",
  "C (SD kelas 3, 4)",
  "D (SD kelas 5, 6)",
  "E (SMP, SMA)",
  "F (Dewasa)",
  "G (Privat keluarga)",
] as const;

/**
 * Hari dan jam yang dipilih pendaftar, misalnya "Sabtu 08.00–09.00". Pendaftar
 * tidak memilih coach: coach ditentukan admin saat menyetujui.
 */
export function sessionChoiceLabel(dayOfWeek: number, startTime: string): string {
  return `${dayName(dayOfWeek)} ${formatSessionTime(startTime)}`;
}

/** 600000 menjadi "Rp600.000". */
export function formatRupiah(amount: number): string {
  return `Rp${amount.toLocaleString("id-ID")}`;
}

export function registrationStatusLabel(status: RegistrationStatus): string {
  switch (status) {
    case "pending":
      return "Menunggu konfirmasi";
    case "approved":
      return "Disetujui";
    case "rejected":
      return "Ditolak";
    case "withdrawn":
      return "Dibatalkan";
  }
}

/** "Sabtu 08.00–09.00 · Coach Aisyah (perempuan)" */
export function slotChoiceLabel(slot: {
  day_of_week: number;
  start_time: string;
  coach_name: string;
  coach_gender: Gender;
}): string {
  return `${dayName(slot.day_of_week)} ${formatSessionTime(slot.start_time)} · ${slot.coach_name} (${genderLabel(slot.coach_gender).toLowerCase()})`;
}

/** Nomor "62812…" ditampilkan sebagai "0812…" seperti yang biasa ditulis. */
export function displayPhone(phone: string): string {
  return phone.startsWith("62") ? `0${phone.slice(2)}` : `+${phone}`;
}

function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1);
}

/**
 * Dua nama dianggap mirip kalau semua kata dari nama yang lebih pendek ada di
 * nama yang lebih panjang: "Zaki" mirip dengan "Zaki Ramadhan". Dipakai untuk
 * memberi tanda ke admin, bukan untuk memutuskan apa pun.
 */
export function isSimilarName(a: string, b: string): boolean {
  const first = nameTokens(a);
  const second = nameTokens(b);
  if (first.length === 0 || second.length === 0) return false;

  const [shorter, longer] =
    first.length <= second.length ? [first, second] : [second, first];
  const words = new Set(longer);
  return shorter.every((token) => words.has(token));
}
