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
import { dayName, formatTime, genderLabel } from "@/lib/format";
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
        description="Jadwal tetap les renang tiap anak."
      />
      <Suspense fallback={<PanelsSkeleton />}>
        <ChildrenList />
      </Suspense>
    </>
  );
}

async function ChildrenList() {
  await requireRole("parent");

  // RLS hanya mengembalikan anak yang terhubung ke akun ini.
  const supabase = await createClient();
  const { data: students, error } = await supabase
    .from("students")
    .select(
      "id, name, gender, enrollments(id, slots(day_of_week, start_time, coaches(name)))",
    )
    .eq("active", true)
    .is("enrollments.end_date", null)
    .order("name");

  if (error) {
    return <EmptyState>Data anak tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }
  if (students.length === 0) {
    return (
      <EmptyState>
        Belum ada anak yang terhubung ke akun ini. Hubungi admin B-Splash.
      </EmptyState>
    );
  }

  return (
    <ul className="grid gap-3">
      {students.map((student, index) => (
        <li key={student.id}>
          <Panel className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={`flex size-11 shrink-0 items-center justify-center rounded-full font-heading text-lg font-semibold text-white ${AVATAR_COLORS[index % AVATAR_COLORS.length]}`}
            >
              {student.name.charAt(0)}
            </span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">{student.name}</h2>
                <Badge variant="outline">{genderLabel(student.gender)}</Badge>
              </div>
              {student.enrollments.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Belum punya jadwal tetap.
                </p>
              ) : (
                <ul className="space-y-0.5 text-sm">
                  {student.enrollments.map((enrollment) => (
                    <li key={enrollment.id}>
                      <span className="font-semibold">
                        {dayName(enrollment.slots.day_of_week)},{" "}
                        {formatTime(enrollment.slots.start_time)}
                      </span>
                      <span className="text-muted-foreground">
                        {" "}
                        · {enrollment.slots.coaches.name}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Panel>
        </li>
      ))}
    </ul>
  );
}
