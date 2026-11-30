import type { Metadata } from "next";
import { Suspense } from "react";
import {
  EmptyState,
  PageHeading,
  Panel,
  PanelsSkeleton,
} from "@/components/page-parts";
import { Badge } from "@/components/ui/badge";
import { requireRole } from "@/lib/auth";
import { formatDateLong, todayInJakarta } from "@/lib/dates";
import { formatTime } from "@/lib/format";
import { bookingStatusLabel, groupBy } from "@/lib/schedule";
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

async function UpcomingBookings() {
  await requireRole("parent");

  // RLS hanya mengembalikan booking milik anak-anak akun ini, dan `!inner`
  // menyaring sesi yang tidak memuat satu pun dari mereka.
  const supabase = await createClient();
  const today = todayInJakarta();
  const { data: sessions, error } = await supabase
    .from("sessions")
    .select(
      "id, session_date, start_time, status, coaches(name), bookings!inner(id, status, students(name))",
    )
    .gte("session_date", today)
    .order("session_date")
    .order("start_time");

  if (error) {
    return <EmptyState>Jadwal tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }
  if (sessions.length === 0) {
    return (
      <EmptyState>
        Belum ada pertemuan terjadwal. Hubungi admin B-Splash kalau anak sudah
        terdaftar.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-6">
      {groupBy(sessions, (session) => session.session_date).map(
        ([date, daySessions]) => (
          <section key={date} aria-labelledby={`date-${date}`} className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 id={`date-${date}`} className="text-lg font-semibold">
                {formatDateLong(date)}
              </h2>
              {date === today ? <Badge>Hari ini</Badge> : null}
            </div>
            <Panel className="p-0">
              <ul className="divide-y">
                {daySessions
                  .flatMap((session) =>
                    session.bookings.map((booking) => ({ session, booking })),
                  )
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
                    const cancelled = session.status === "cancelled";
                    const showStatus = cancelled || booking.status !== "booked";

                    return (
                      <li
                        key={booking.id}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold">{booking.students.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {formatTime(session.start_time)} ·{" "}
                            {session.coaches.name}
                          </p>
                        </div>
                        {showStatus ? (
                          <Badge variant="secondary">
                            {cancelled
                              ? "Sesi dibatalkan"
                              : bookingStatusLabel(booking.status)}
                          </Badge>
                        ) : null}
                      </li>
                    );
                  })}
              </ul>
            </Panel>
          </section>
        ),
      )}
    </div>
  );
}
