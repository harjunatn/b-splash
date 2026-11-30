// Semua tanggal jadwal disimpan sebagai "YYYY-MM-DD" dan dibaca dalam WIB,
// sama dengan private.today() di database.

const TIME_ZONE = "Asia/Jakarta";

const partsFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const longFormat = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const shortFormat = new Intl.DateTimeFormat("id-ID", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

function toDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

/**
 * Tanggal hari ini di WIB. Membaca jam, jadi hanya boleh dipanggil saat
 * request (setelah sesi dibaca), bukan di bagian halaman yang di-prerender.
 */
export function todayInJakarta(): string {
  const parts = partsFormat.formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Menggeser tanggal "YYYY-MM-DD" sejumlah hari. */
export function addDays(date: string, days: number): string {
  const shifted = toDate(date);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

export function isDateString(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = toDate(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** "Sabtu, 5 Desember 2026" */
export function formatDateLong(date: string): string {
  return longFormat.format(toDate(date));
}

/** "Sab, 5 Des" */
export function formatDateShort(date: string): string {
  return shortFormat.format(toDate(date));
}

const clockFormat = new Intl.DateTimeFormat("id-ID", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** Jam WIB dari sebuah timestamp, misalnya "08.02". */
export function formatClock(timestamp: string): string {
  return clockFormat.format(new Date(timestamp)).replace(":", ".");
}

const dayFormat = new Intl.DateTimeFormat("id-ID", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** Tanggal WIB dari sebuah timestamp, misalnya "30 Nov 2026". */
export function formatDay(timestamp: string): string {
  return dayFormat.format(new Date(timestamp));
}

const monthFormat = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function isMonthString(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** Rentang tanggal sebuah bulan ("YYYY-MM") beserta bulan sebelum dan sesudahnya. */
export function monthRange(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const first = new Date(Date.UTC(year, monthNumber - 1, 1));

  return {
    from: iso(first),
    to: iso(new Date(Date.UTC(year, monthNumber, 0))),
    previous: iso(new Date(Date.UTC(year, monthNumber - 2, 1))).slice(0, 7),
    next: iso(new Date(Date.UTC(year, monthNumber, 1))).slice(0, 7),
    label: monthFormat.format(first),
  };
}
