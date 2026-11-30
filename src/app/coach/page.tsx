import type { Metadata } from "next";
import { Suspense } from "react";
import { EventBanners } from "@/components/events/event-banners";
import {
  EmptyState,
  PageHeading,
  PanelsSkeleton,
} from "@/components/page-parts";
import { SessionCard } from "@/components/session-card";
import { Badge } from "@/components/ui/badge";
import { requireRole } from "@/lib/auth";
import { formatDateLong, todayInJakarta } from "@/lib/dates";
import { groupBy, occupiesSeat } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Sesi mengajar" };

export default function CoachSessionsPage() {
  return (
    <>
      <PageHeading
        title="Sesi mengajar"
        description="Pertemuan mendatang dan murid di tiap sesi."
      />
      <Suspense fallback={<PanelsSkeleton count={3} />}>
        <CoachHome />
      </Suspense>
    </>
  );
}

async function CoachHome() {
  const user = await requireRole("coach");

  return (
    <>
      <EventBanners basePath="/coach/event" />
      <UpcomingSessions userId={user.id} />
    </>
  );
}

async function UpcomingSessions({ userId }: { userId: string }) {
  const supabase = await createClient();
  const { data: coach } = await supabase
    .from("coaches")
    .select("id")
    .eq("profile_id", userId)
    .maybeSingle();

  if (!coach) {
    return (
      <EmptyState>
        Akun ini belum terhubung ke data coach. Hubungi admin B-Splash.
      </EmptyState>
    );
  }

  const today = todayInJakarta();
  const { data: sessions, error } = await supabase
    .from("sessions")
    .select(
      "id, session_date, start_time, capacity, bookings(id, status, students(name))",
    )
    .eq("coach_id", coach.id)
    .eq("status", "scheduled")
    .gte("session_date", today)
    .order("session_date")
    .order("start_time");

  if (error) {
    return <EmptyState>Jadwal tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }
  if (sessions.length === 0) {
    return <EmptyState>Belum ada sesi mendatang.</EmptyState>;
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
            <ul className="grid gap-3">
              {daySessions.map((session) => (
                <li key={session.id}>
                  <SessionCard
                    startTime={session.start_time}
                    names={session.bookings
                      .filter((b) => occupiesSeat(b.status))
                      .map((b) => b.students.name)}
                    capacity={session.capacity}
                    emptyText="Belum ada murid di sesi ini."
                    href={`/coach/sesi/${session.id}`}
                  />
                </li>
              ))}
            </ul>
          </section>
        ),
      )}
    </div>
  );
}
