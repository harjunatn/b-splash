import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { csvResponse } from "@/lib/csv";
import { isMonthString, monthRange, todayInJakarta } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

/** Unduhan CSV rekap absensi satu bulan. Hanya untuk admin. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (user?.role !== "admin") {
    return new Response("Hanya admin yang bisa mengunduh rekap.", { status: 403 });
  }

  const requested = request.nextUrl.searchParams.get("bulan");
  const month = isMonthString(requested)
    ? requested
    : todayInJakarta().slice(0, 7);
  const range = monthRange(month);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("attendance_recap", {
    p_from: range.from,
    p_to: range.to,
  });
  if (error) {
    return new Response("Rekap tidak bisa dibuat. Coba lagi.", { status: 500 });
  }

  return csvResponse(`absensi-${month}.csv`, [
    ["Murid", "Hadir", "Tidak hadir", "Belum dicatat"],
    ...data.map((row) => [
      row.student_name,
      row.attended,
      row.missed,
      row.unmarked,
    ]),
  ]);
}
