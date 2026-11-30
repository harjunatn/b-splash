import type { Metadata } from "next";
import { Suspense } from "react";
import {
  EmptyState,
  PageHeading,
  PanelsSkeleton,
} from "@/components/page-parts";
import { SessionCard } from "@/components/session-card";
import { requireRole } from "@/lib/auth";
import { dayName } from "@/lib/format";
import { groupBy, mondayFirst } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Slot mingguan" };

export default function CoachSlotsPage() {
  return (
    <>
      <PageHeading
        title="Slot mingguan"
        description="Jadwal tetap tiap minggu dan murid tetap di tiap slot."
      />
      <Suspense fallback={<PanelsSkeleton count={3} />}>
        <CoachSlots />
      </Suspense>
    </>
  );
}

async function CoachSlots() {
  const user = await requireRole("coach");

  const supabase = await createClient();
  const { data: coach } = await supabase
    .from("coaches")
    .select("id")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (!coach) {
    return (
      <EmptyState>
        Akun ini belum terhubung ke data coach. Hubungi admin B-Splash.
      </EmptyState>
    );
  }

  const { data: slots, error } = await supabase
    .from("slots")
    .select(
      "id, day_of_week, start_time, capacity, enrollments(id, students(name))",
    )
    .eq("coach_id", coach.id)
    .eq("active", true)
    .is("enrollments.end_date", null);

  if (error) {
    return <EmptyState>Jadwal tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }
  if (slots.length === 0) {
    return <EmptyState>Belum ada slot mengajar.</EmptyState>;
  }

  const sorted = [...slots].sort(
    (a, b) =>
      mondayFirst(a.day_of_week) - mondayFirst(b.day_of_week) ||
      a.start_time.localeCompare(b.start_time),
  );

  return (
    <div className="space-y-6">
      {groupBy(sorted, (slot) => String(slot.day_of_week)).map(
        ([day, daySlots]) => (
          <section key={day} aria-labelledby={`day-${day}`} className="space-y-3">
            <h2 id={`day-${day}`} className="text-lg font-semibold">
              {dayName(Number(day))}
            </h2>
            <ul className="grid gap-3">
              {daySlots.map((slot) => (
                <li key={slot.id}>
                  <SessionCard
                    startTime={slot.start_time}
                    names={slot.enrollments.map((e) => e.students.name)}
                    capacity={slot.capacity}
                    emptyText="Belum ada murid tetap di slot ini."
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
