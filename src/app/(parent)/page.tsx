import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EventBanners } from "@/components/events/event-banners";
import {
  EmptyState,
  PageHeading,
  Panel,
  PanelsSkeleton,
} from "@/components/page-parts";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth";
import { formatDateLong, monthRange, todayInJakarta } from "@/lib/dates";
import { dayName, formatSessionTime, genderLabel } from "@/lib/format";
import { hasStartedBy } from "@/lib/payments";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Anak saya" };

const AVATAR_COLORS = [
  "bg-bs-blue",
  "bg-bs-pink",
  "bg-bs-green",
  "bg-bs-sky",
  "bg-bs-red",
];

export default function ParentHomePage() {
  return (
    <>
      <PageHeading
        title="Anak saya"
        description="Jadwal tetap, pertemuan berikutnya, dan status pembayaran tiap anak."
      />
      <Suspense fallback={<PanelsSkeleton />}>
        <ParentHome />
      </Suspense>
    </>
  );
}

async function ParentHome() {
  await requireRole("parent");

  return (
    <>
      <EventBanners basePath="/event" />
      <ChildrenList />
      <SiblingRegistration />
    </>
  );
}

/** Tautan untuk mendaftarkan anak lain, dengan jumlah yang masih menunggu. */
async function SiblingRegistration() {
  const supabase = await createClient();
  // RLS hanya mengembalikan pendaftaran dari akun ini.
  const { count } = await supabase
    .from("registrations")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");

  return (
    <p className="mt-5 text-center text-sm text-muted-foreground">
      {count ? `${count} pendaftaran menunggu konfirmasi admin. ` : null}
      <Link href="/daftar" className="font-semibold text-primary">
        {count ? "Lihat pendaftaran" : "Daftarkan anak lain"}
      </Link>
    </p>
  );
}

async function ChildrenList() {
  // RLS hanya mengembalikan anak dan booking yang terhubung ke akun ini.
  const supabase = await createClient();
  const today = todayInJakarta();
  const month = monthRange(today.slice(0, 7));
  const [students, upcoming, payments] = await Promise.all([
    supabase
      .from("students")
      .select(
        "id, name, gender, enrollments(id, start_date, slots(day_of_week, start_time, coaches(name)))",
      )
      .eq("active", true)
      .is("enrollments.end_date", null)
      .order("name"),
    supabase
      .from("sessions")
      .select(
        "id, session_date, start_time, coaches(name), bookings!inner(student_id, status)",
      )
      .eq("status", "scheduled")
      .gte("session_date", today)
      .in("bookings.status", ["booked", "pending"])
      .order("session_date")
      .order("start_time")
      .limit(60),
    // Bulan ini dan sesudahnya: murid baru bisa sudah lunas untuk bulan depan.
    supabase
      .from("payments")
      .select("student_id, period")
      .gte("period", month.from)
      .eq("status", "paid"),
  ]);
  const paidPeriods = new Set(
    (payments.data ?? []).map((p) => `${p.student_id}:${p.period}`),
  );

  if (students.error) {
    return <EmptyState>Data anak tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }
  if (students.data.length === 0) {
    return (
      <EmptyState>
        Belum ada anak yang terhubung ke akun ini. Hubungi admin B-Splash.
      </EmptyState>
    );
  }

  // Sesi sudah terurut, jadi sesi pertama yang memuat seorang anak adalah
  // pertemuan berikutnya untuk anak itu.
  const nextSession = (studentId: string) =>
    upcoming.data?.find((session) =>
      session.bookings.some((b) => b.student_id === studentId),
    );

  return (
    <ul className="grid gap-3">
      {students.data.map((student, index) => {
        const next = nextSession(student.id);
        // Murid yang baru mulai bulan depan ditagih untuk bulan mulainya,
        // bukan untuk bulan ini.
        const firstStart = student.enrollments
          .map((e) => e.start_date)
          .sort()[0];
        const billed =
          firstStart && !hasStartedBy(student.enrollments, month.to)
            ? monthRange(firstStart.slice(0, 7))
            : month;
        const paid = paidPeriods.has(`${student.id}:${billed.from}`);

        return (
          <li key={student.id}>
            <Panel className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className={`flex size-11 shrink-0 items-center justify-center rounded-full font-heading text-lg font-semibold text-white ${AVATAR_COLORS[index % AVATAR_COLORS.length]}`}
              >
                {student.name.charAt(0)}
              </span>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold">{student.name}</h2>
                  <Badge variant="outline">{genderLabel(student.gender)}</Badge>
                </div>

                <dl className="space-y-1.5 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Jadwal tetap</dt>
                    <dd className="font-semibold">
                      {student.enrollments.length === 0
                        ? "Belum punya jadwal tetap"
                        : student.enrollments
                            .map(
                              (e) =>
                                `${dayName(e.slots.day_of_week)}, ${formatSessionTime(e.slots.start_time)} · ${e.slots.coaches.name}`,
                            )
                            .join("; ")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      Pertemuan berikutnya
                    </dt>
                    <dd className="font-semibold">
                      {next
                        ? `${formatDateLong(next.session_date)}, ${formatSessionTime(next.start_time)}`
                        : "Belum ada pertemuan terjadwal"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      Pembayaran {billed.label}
                    </dt>
                    <dd
                      className={`font-semibold ${paid ? "text-bs-green-ink" : "text-bs-red-ink"}`}
                    >
                      {paid ? "Lunas" : "Belum lunas"}
                    </dd>
                  </div>
                </dl>

                <Link
                  href={`/anak/${student.id}`}
                  className={buttonVariants({
                    variant: "outline",
                    className: "h-10",
                  })}
                >
                  Kartu QR dan riwayat hadir
                </Link>
              </div>
            </Panel>
          </li>
        );
      })}
    </ul>
  );
}
