import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  EmptyState,
  PageHeading,
  Panel,
  PanelsSkeleton,
} from "@/components/page-parts";
import { Badge } from "@/components/ui/badge";
import { requireRole } from "@/lib/auth";
import { addDays, formatDateLong, todayInJakarta } from "@/lib/dates";
import { formatSessionTime } from "@/lib/format";
import { groupBy } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Jadwal" };

export default function ParentSchedulePage() {
  return (
    <>
      <PageHeading
        title="Jadwal"
        description="Pertemuan mendatang untuk semua anak, sampai 6 minggu ke depan."
      />
      <Suspense fallback={<PanelsSkeleton count={3} />}>
        <UpcomingBookings />
      </Suspense>
    </>
  );
}

const linkClass = "shrink-0 text-sm font-semibold text-primary";

async function UpcomingBookings() {
  await requireRole("parent");

  // RLS hanya mengembalikan booking dan pengajuan milik anak-anak akun ini,
  // dan `!inner` menyaring sesi yang tidak memuat satu pun dari mereka.
  const supabase = await createClient();
  const today = todayInJakarta();
  const [sessions, requests, cancelled] = await Promise.all([
    supabase
      .from("sessions")
      .select(
        "id, session_date, start_time, status, coaches(name), bookings!inner(id, status, kind, students(name))",
      )
      .gte("session_date", today)
      .order("session_date")
      .order("start_time"),
    supabase
      .from("reschedule_requests")
      .select("status, from_booking_id")
      .in("status", ["pending", "approved"]),
    // Hak ganti jadwal berlaku 14 hari sejak sesi yang dibatalkan.
    supabase
      .from("bookings")
      .select(
        "id, students(name), sessions!inner(session_date, start_time, cancel_reason, coaches(name))",
      )
      .eq("status", "cancelled")
      .gte("sessions.session_date", addDays(today, -14)),
  ]);

  if (sessions.error) {
    return <EmptyState>Jadwal tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }

  const requestByBooking = new Map(
    (requests.data ?? []).map((r) => [r.from_booking_id, r.status]),
  );
  const makeupRights = (cancelled.data ?? [])
    .filter((b) => requestByBooking.get(b.id) !== "approved")
    .sort((a, b) =>
      a.sessions.session_date.localeCompare(b.sessions.session_date),
    );

  // Booking yang sudah dipindah tidak ditampilkan: penggantinya sudah ada di daftar.
  const rows = sessions.data.flatMap((session) =>
    session.bookings
      .filter((booking) => booking.status !== "moved")
      .map((booking) => ({ session, booking })),
  );

  return (
    <div className="space-y-6">
      {makeupRights.length > 0 ? (
        <section aria-labelledby="makeup-heading" className="space-y-3">
          <h2 id="makeup-heading" className="text-lg font-semibold">
            Sesi yang dibatalkan B-Splash
          </h2>
          <Panel className="p-0">
            <ul className="divide-y">
              {makeupRights.map((booking) => {
                const pending = requestByBooking.get(booking.id) === "pending";
                return (
                  <li
                    key={booking.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold">{booking.students.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {formatDateLong(booking.sessions.session_date)},{" "}
                        {formatSessionTime(booking.sessions.start_time)}
                        {booking.sessions.cancel_reason
                          ? ` · ${booking.sessions.cancel_reason}`
                          : ""}
                      </p>
                    </div>
                    <Link href={`/reschedule/${booking.id}`} className={linkClass}>
                      {pending ? "Lihat pengajuan" : "Pilih pengganti"}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </section>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState>
          Belum ada pertemuan terjadwal. Hubungi admin B-Splash kalau anak sudah
          terdaftar.
        </EmptyState>
      ) : (
        groupBy(rows, (row) => row.session.session_date).map(([date, dayRows]) => (
          <section key={date} aria-labelledby={`date-${date}`} className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 id={`date-${date}`} className="text-lg font-semibold">
                {formatDateLong(date)}
              </h2>
              {date === today ? <Badge>Hari ini</Badge> : null}
            </div>
            <Panel className="p-0">
              <ul className="divide-y">
                {[...dayRows]
                  // Satu baris per anak, diurutkan jam lalu nama.
                  .sort(
                    (a, b) =>
                      a.session.start_time.localeCompare(b.session.start_time) ||
                      a.booking.students.name.localeCompare(
                        b.booking.students.name,
                        "id",
                      ),
                  )
                  .map(({ session, booking }) => {
                    const request = requestByBooking.get(booking.id);
                    const state = rowState({
                      status: booking.status,
                      isMakeup: booking.kind === "makeup",
                      sessionCancelled: session.status === "cancelled",
                      isFuture: date > today,
                      request,
                    });

                    return (
                      <li
                        key={booking.id}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold">{booking.students.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {formatSessionTime(session.start_time)} ·{" "}
                            {session.coaches.name}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          {state.badge ? (
                            <Badge variant="secondary">{state.badge}</Badge>
                          ) : null}
                          {state.action ? (
                            <Link
                              href={`/reschedule/${booking.id}`}
                              className={linkClass}
                            >
                              {state.action}
                            </Link>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
              </ul>
            </Panel>
          </section>
        ))
      )}
    </div>
  );
}

/** Label dan tautan yang tampil di satu baris jadwal. */
function rowState({
  status,
  isMakeup,
  sessionCancelled,
  isFuture,
  request,
}: {
  status: string;
  isMakeup: boolean;
  sessionCancelled: boolean;
  isFuture: boolean;
  request: string | undefined;
}): { badge?: string; action?: string } {
  if (status === "cancelled" || sessionCancelled) {
    if (request === "approved") return { badge: "Sudah diganti" };
    return {
      badge: "Sesi dibatalkan",
      action: request === "pending" ? "Lihat pengajuan" : "Pilih pengganti",
    };
  }
  if (status === "pending") return { badge: "Menunggu approval" };
  if (status === "attended") return { badge: "Hadir" };
  if (status === "missed") return { badge: "Tidak hadir" };

  if (request === "pending") {
    return { badge: "Diajukan pindah", action: "Lihat pengajuan" };
  }
  return {
    badge: isMakeup ? "Pengganti" : undefined,
    // Pindah jadwal paling lambat sehari sebelum sesi.
    action: isFuture ? "Pindah jadwal" : undefined,
  };
}
