import type { Database } from "@/lib/database.types";

export type BookingStatus = Database["public"]["Enums"]["booking_status"];

const SEAT_STATUSES: ReadonlySet<BookingStatus> = new Set([
  "booked",
  "pending",
  "attended",
]);

/** Status booking yang menempati kursi di sebuah sesi. */
export function occupiesSeat(status: BookingStatus): boolean {
  return SEAT_STATUSES.has(status);
}

export function bookingStatusLabel(status: BookingStatus): string {
  switch (status) {
    case "booked":
      return "Terjadwal";
    case "pending":
      return "Menunggu approval";
    case "attended":
      return "Hadir";
    case "missed":
      return "Tidak hadir";
    case "moved":
      return "Dipindah";
    case "cancelled":
      return "Dibatalkan";
  }
}

/** Mengelompokkan baris berdasarkan satu kunci, dengan urutan kemunculan dijaga. */
export function groupBy<T>(
  rows: readonly T[],
  key: (row: T) => string,
): Array<[string, T[]]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const group = groups.get(k);
    if (group) group.push(row);
    else groups.set(k, [row]);
  }
  return [...groups];
}

/** Urutan hari mulai Senin, supaya Sabtu dan Minggu berdekatan di akhir. */
export function mondayFirst(dayOfWeek: number): number {
  return (dayOfWeek + 6) % 7;
}
