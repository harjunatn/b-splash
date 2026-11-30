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
import { monthRange, todayInJakarta } from "@/lib/dates";
import { roleLabel } from "@/lib/format";
import { hasStartedBy } from "@/lib/payments";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ringkasan" };

export default function AdminHomePage() {
  return (
    <>
      <PageHeading
        title="Ringkasan"
        description="Gambaran data B-Splash saat ini."
      />
      <Suspense fallback={<PanelsSkeleton />}>
        <AdminOverview />
      </Suspense>
    </>
  );
}

async function AdminOverview() {
  await requireRole("admin");

  const supabase = await createClient();
  const countActive = (table: "coaches" | "students" | "slots") =>
    supabase
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq("active", true);

  const today = todayInJakarta();
  const month = monthRange(today.slice(0, 7));

  const [
    coaches,
    students,
    slots,
    pendingRequests,
    pendingRegistrations,
    todaySessions,
    paidThisMonth,
    billable,
    invites,
  ] = await Promise.all([
    countActive("coaches"),
    countActive("students"),
    countActive("slots"),
    supabase
      .from("reschedule_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    supabase
      .from("registrations")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    supabase
      .from("sessions")
      .select("id", { count: "exact", head: true })
      .eq("session_date", today)
      .eq("status", "scheduled"),
    supabase
      .from("payments")
      .select("id", { count: "exact", head: true })
      .eq("period", month.from)
      .eq("status", "paid"),
    // Untuk menghitung siapa yang ditagih bulan ini: murid yang baru mulai
    // bulan depan belum termasuk.
    supabase
      .from("students")
      .select("id, enrollments(start_date)")
      .eq("active", true)
      .limit(1000),
    supabase
      .from("invites")
      .select("id, role, recipient_name")
      .is("claimed_by", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at"),
  ]);

  const stats = [
    { label: "Coach aktif", value: coaches.count, color: "text-bs-blue" },
    { label: "Murid aktif", value: students.count, color: "text-bs-pink" },
    { label: "Slot mingguan", value: slots.count, color: "text-bs-green" },
  ];

  // Hal yang menunggu keputusan admin, tampil paling atas.
  const waiting = [
    {
      href: "/admin/reschedule",
      count: pendingRequests.count ?? 0,
      label: "pengajuan pindah jadwal menunggu keputusan",
    },
    {
      href: "/admin/pendaftaran",
      count: pendingRegistrations.count ?? 0,
      label: "pendaftaran murid baru menunggu keputusan",
    },
  ].filter((item) => item.count > 0);
  const billedCount = (billable.data ?? []).filter((student) =>
    hasStartedBy(student.enrollments, month.to),
  ).length;
  const unpaid = Math.max(0, billedCount - (paidThisMonth.count ?? 0));
  const shortcuts = [
    {
      href: "/admin/jadwal",
      label: "Sesi hari ini",
      value: todaySessions.count ?? 0,
    },
    {
      href: "/admin/pembayaran?tampil=belum",
      label: `Belum lunas ${month.label}`,
      value: unpaid,
    },
  ];

  return (
    <div className="space-y-6">
      {waiting.length > 0 ? (
        <ul className="grid gap-2">
          {waiting.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="flex items-center justify-between gap-3 rounded-2xl bg-bs-yellow px-4 py-3 font-semibold text-bs-ink"
              >
                <span>
                  {item.count} {item.label}
                </span>
                <span aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      <dl className="grid grid-cols-3 gap-3">
        {stats.map((stat) => (
          <Panel key={stat.label} className="flex flex-col-reverse gap-1">
            <dt className="text-sm text-muted-foreground">{stat.label}</dt>
            <dd className={`font-heading text-3xl font-semibold ${stat.color}`}>
              {stat.value ?? "–"}
            </dd>
          </Panel>
        ))}
      </dl>

      <ul className="grid gap-3 sm:grid-cols-2">
        {shortcuts.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="flex items-center justify-between gap-3 rounded-2xl bg-card px-4 py-3 shadow-xs ring-1 ring-foreground/10 transition-colors hover:bg-secondary"
            >
              <span className="text-sm text-muted-foreground">{item.label}</span>
              <span className="font-heading text-2xl font-semibold">
                {item.value}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <section aria-labelledby="pending-invites" className="space-y-3">
        <h2 id="pending-invites" className="text-lg font-semibold">
          Undangan yang belum diterima
        </h2>
        {invites.error ? (
          <EmptyState>Undangan tidak bisa dimuat. Coba muat ulang.</EmptyState>
        ) : invites.data.length === 0 ? (
          <EmptyState>Tidak ada undangan yang menunggu.</EmptyState>
        ) : (
          <Panel className="p-0">
            <ul className="divide-y">
              {invites.data.map((invite) => (
                <li
                  key={invite.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <span className="truncate font-semibold">
                    {invite.recipient_name ?? "Tanpa nama"}
                  </span>
                  <Badge variant="secondary">{roleLabel(invite.role)}</Badge>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </section>
    </div>
  );
}
