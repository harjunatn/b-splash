import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { csvResponse } from "@/lib/csv";
import {
  formatDay,
  isMonthString,
  monthRange,
  todayInJakarta,
} from "@/lib/dates";
import { hasStartedBy } from "@/lib/payments";
import { createClient } from "@/lib/supabase/server";

/** Unduhan CSV status pembayaran satu bulan. Hanya untuk admin. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (user?.role !== "admin") {
    return new Response("Hanya admin yang bisa mengunduh data pembayaran.", {
      status: 403,
    });
  }

  const requested = request.nextUrl.searchParams.get("bulan");
  const month = isMonthString(requested)
    ? requested
    : todayInJakarta().slice(0, 7);
  const range = monthRange(month);

  const supabase = await createClient();
  const [students, payments] = await Promise.all([
    supabase
      .from("students")
      .select("id, name, enrollments(start_date)")
      .eq("active", true)
      .order("name")
      .limit(1000),
    supabase
      .from("payments")
      .select("student_id, status, paid_at")
      .eq("period", range.from),
  ]);
  if (students.error || payments.error) {
    return new Response("Data tidak bisa dibuat. Coba lagi.", { status: 500 });
  }

  const paidAt = new Map(
    payments.data
      .filter((payment) => payment.status === "paid")
      .map((payment) => [payment.student_id, payment.paid_at]),
  );

  return csvResponse(`pembayaran-${month}.csv`, [
    ["Murid", "Status", "Ditandai lunas"],
    // Murid yang baru mulai setelah bulan ini belum ditagih untuk bulan ini.
    ...students.data
      .filter((student) => hasStartedBy(student.enrollments, range.to))
      .map((student) => {
        const date = paidAt.get(student.id);
        return [
          student.name,
          paidAt.has(student.id) ? "Lunas" : "Belum lunas",
          date ? formatDay(date) : "",
        ];
      }),
  ]);
}
