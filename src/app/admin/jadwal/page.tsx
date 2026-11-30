import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, FormSubmit } from "@/components/action-form";
import {
  EmptyState,
  PageHeading,
  PanelsSkeleton,
} from "@/components/page-parts";
import { SessionCard } from "@/components/session-card";
import { refreshSchedule } from "@/lib/actions/admin";
import { requireRole } from "@/lib/auth";
import {
  formatDateLong,
  formatDateShort,
  isDateString,
  todayInJakarta,
} from "@/lib/dates";
import { occupiesSeat } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Sesi" };

type Props = PageProps<"/admin/jadwal">;

export default function AdminSessionsPage({ searchParams }: Props) {
  return (
    <>
      <PageHeading
        title="Sesi"
        description="Pertemuan per tanggal, dibuat otomatis sampai 6 minggu ke depan."
      />
      <Suspense fallback={<PanelsSkeleton count={3} />}>
        <SessionBrowser searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function SessionBrowser({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  await requireRole("admin");

  const supabase = await createClient();
  const today = todayInJakarta();

  const { data: dateRows, error: datesError } = await supabase
    .from("sessions")
    .select("session_date")
    .gte("session_date", today)
    .order("session_date");
  if (datesError) {
    return <EmptyState>Jadwal tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }

  const dates = [...new Set(dateRows.map((row) => row.session_date))];
  const refreshForm = (
    <ActionForm action={refreshSchedule} resetOnSuccess={false}>
      <FormSubmit variant="outline" size="sm" pendingLabel="Memperbarui…">
        Perbarui jadwal
      </FormSubmit>
    </ActionForm>
  );

  if (dates.length === 0) {
    return (
      <div className="space-y-4">
        <EmptyState>
          Belum ada sesi mendatang. Tambah slot mingguan dulu, lalu sesi dibuat
          otomatis.
        </EmptyState>
        {refreshForm}
      </div>
    );
  }

  const selected =
    isDateString(params.tanggal) && dates.includes(params.tanggal)
      ? params.tanggal
      : dates[0];

  const { data: sessions, error } = await supabase
    .from("sessions")
    .select(
      "id, start_time, capacity, status, coaches(name), bookings(id, status, students(name))",
    )
    .eq("session_date", selected)
    .order("start_time");
  if (error) {
    return <EmptyState>Sesi tidak bisa dimuat. Coba muat ulang.</EmptyState>;
  }

  const sorted = [...sessions].sort(
    (a, b) =>
      a.start_time.localeCompare(b.start_time) ||
      a.coaches.name.localeCompare(b.coaches.name, "id"),
  );
  const totalStudents = sorted.reduce(
    (sum, s) => sum + s.bookings.filter((b) => occupiesSeat(b.status)).length,
    0,
  );

  return (
    <div className="space-y-5">
      <nav aria-label="Pilih tanggal">
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {dates.map((date) => {
            const active = date === selected;
            return (
              <li key={date} className="shrink-0">
                <Link
                  href={`/admin/jadwal?tanggal=${date}`}
                  aria-current={active ? "date" : undefined}
                  className={cn(
                    "block rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition-colors",
                    active
                      ? "bg-primary text-primary-foreground ring-primary"
                      : "bg-card text-foreground ring-foreground/10 hover:bg-secondary",
                  )}
                >
                  {date === today ? "Hari ini" : formatDateShort(date)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{formatDateLong(selected)}</h2>
          <p className="text-sm text-muted-foreground">
            {sorted.length} sesi · {totalStudents} murid
          </p>
        </div>
        {refreshForm}
      </div>

      <ul className="grid gap-3 sm:grid-cols-2">
        {sorted.map((session) => (
          <li key={session.id}>
            <SessionCard
              startTime={session.start_time}
              title={
                session.status === "cancelled"
                  ? `${session.coaches.name} (dibatalkan)`
                  : session.coaches.name
              }
              names={session.bookings
                .filter((b) => occupiesSeat(b.status))
                .map((b) => b.students.name)}
              capacity={session.capacity}
              muted={session.status === "cancelled"}
              href={`/admin/jadwal/${session.id}`}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
