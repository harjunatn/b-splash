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
import { dayName, formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Jadwal mengajar" };

export default function CoachHomePage() {
  return (
    <>
      <PageHeading
        title="Jadwal mengajar"
        description="Slot mingguan dan murid tetap di tiap slot."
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
    .is("enrollments.end_date", null)
    .order("start_time");

  if (error) {
    return <EmptyState>Jadwal tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }
  if (slots.length === 0) {
    return <EmptyState>Belum ada slot mengajar.</EmptyState>;
  }

  // Urutkan mulai Senin, supaya Sabtu dan Minggu berdekatan di akhir.
  const sorted = [...slots].sort(
    (a, b) =>
      ((a.day_of_week + 6) % 7) - ((b.day_of_week + 6) % 7) ||
      a.start_time.localeCompare(b.start_time),
  );

  return (
    <ul className="grid gap-3">
      {sorted.map((slot) => {
        const names = slot.enrollments
          .map((enrollment) => enrollment.students.name)
          .sort((a, b) => a.localeCompare(b, "id"));
        const isFull = names.length >= slot.capacity;

        return (
          <li key={slot.id}>
            <Panel className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">
                  {dayName(slot.day_of_week)}, {formatTime(slot.start_time)}
                </h2>
                <Badge variant={isFull ? "default" : "secondary"}>
                  {names.length}/{slot.capacity} anak
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {names.length > 0
                  ? names.join(", ")
                  : "Belum ada murid tetap di slot ini."}
              </p>
            </Panel>
          </li>
        );
      })}
    </ul>
  );
}
