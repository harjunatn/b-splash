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
import { roleLabel } from "@/lib/format";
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

  const [coaches, students, slots, invites] = await Promise.all([
    countActive("coaches"),
    countActive("students"),
    countActive("slots"),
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

  return (
    <div className="space-y-6">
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
