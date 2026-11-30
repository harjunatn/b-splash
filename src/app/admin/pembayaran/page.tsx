import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, FormSubmit } from "@/components/action-form";
import {
  EmptyState,
  PageHeading,
  Panel,
  PanelsSkeleton,
} from "@/components/page-parts";
import { buttonVariants } from "@/components/ui/button";
import { setPayment } from "@/lib/actions/admin";
import { requireRole } from "@/lib/auth";
import {
  formatDay,
  isMonthString,
  monthRange,
  todayInJakarta,
} from "@/lib/dates";
import { hasStartedBy } from "@/lib/payments";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Pembayaran" };

type Props = PageProps<"/admin/pembayaran">;

const FILTERS = [
  { key: "semua", label: "Semua" },
  { key: "belum", label: "Belum lunas" },
  { key: "lunas", label: "Lunas" },
] as const;

export default function AdminPaymentsPage({ searchParams }: Props) {
  return (
    <>
      <PageHeading
        title="Pembayaran"
        description="Tandai murid yang sudah membayar les bulan ini. Bukti transfer tetap dikirim lewat WhatsApp."
      />
      <Suspense fallback={<PanelsSkeleton count={3} />}>
        <PaymentList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function PaymentList({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  await requireRole("admin");

  const month = isMonthString(params.bulan)
    ? params.bulan
    : todayInJakarta().slice(0, 7);
  const range = monthRange(month);
  const filter =
    FILTERS.find((option) => option.key === params.tampil)?.key ?? "semua";

  const supabase = await createClient();
  const [students, payments] = await Promise.all([
    supabase
      .from("students")
      .select("id, name, enrollments(start_date)")
      .eq("active", true)
      .order("name")
      .limit(1000),
    supabase
      .from("payments")
      .select("student_id, status, paid_at")
      .eq("period", range.from),
  ]);

  if (students.error || payments.error) {
    return (
      <EmptyState>Data pembayaran tidak bisa dimuat. Coba muat ulang.</EmptyState>
    );
  }

  const paidAt = new Map(
    payments.data
      .filter((payment) => payment.status === "paid")
      .map((payment) => [payment.student_id, payment.paid_at]),
  );
  // Murid yang baru mulai setelah bulan ini belum ditagih untuk bulan ini.
  const started = students.data.filter((student) =>
    hasStartedBy(student.enrollments, range.to),
  );
  const notStarted = students.data.length - started.length;
  const rows = started.map((student) => ({
    ...student,
    paid: paidAt.has(student.id),
    paidAt: paidAt.get(student.id) ?? null,
  }));
  const paidCount = rows.filter((row) => row.paid).length;
  const visible = rows.filter((row) =>
    filter === "semua" ? true : filter === "lunas" ? row.paid : !row.paid,
  );

  const monthLink = (target: string) =>
    `/admin/pembayaran?bulan=${target}${filter === "semua" ? "" : `&tampil=${filter}`}`;

  return (
    <div className="space-y-4">
      <nav
        aria-label="Pilih bulan"
        className="flex items-center justify-between gap-3"
      >
        <Link
          href={monthLink(range.previous)}
          className={buttonVariants({ variant: "outline", className: "h-10" })}
        >
          ← Sebelumnya
        </Link>
        <h2 className="text-lg font-semibold">{range.label}</h2>
        <Link
          href={monthLink(range.next)}
          className={buttonVariants({ variant: "outline", className: "h-10" })}
        >
          Berikutnya →
        </Link>
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">
            {paidCount} lunas, {rows.length - paidCount} belum, dari{" "}
            {rows.length} murid aktif
          </p>
          {notStarted > 0 ? (
            <p className="text-sm text-muted-foreground">
              {notStarted} murid baru mulai setelah bulan ini, jadi belum
              ditagih.
            </p>
          ) : null}
        </div>
        <a
          href={`/admin/pembayaran/export?bulan=${month}`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Unduh CSV
        </a>
      </div>

      <nav aria-label="Saring daftar">
        <ul className="flex flex-wrap gap-2">
          {FILTERS.map((option) => {
            const active = option.key === filter;
            return (
              <li key={option.key}>
                <Link
                  href={`/admin/pembayaran?bulan=${month}${option.key === "semua" ? "" : `&tampil=${option.key}`}`}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "block rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition-colors",
                    active
                      ? "bg-primary text-primary-foreground ring-primary"
                      : "bg-card text-foreground ring-foreground/10 hover:bg-secondary",
                  )}
                >
                  {option.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {visible.length === 0 ? (
        <EmptyState>
          {rows.length === 0
            ? "Belum ada murid aktif."
            : "Tidak ada murid di saringan ini."}
        </EmptyState>
      ) : (
        <Panel className="p-0">
          <ul className="divide-y">
            {visible.map((row) => (
              <li
                key={row.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold">{row.name}</p>
                  <p
                    className={cn(
                      "text-sm font-semibold",
                      row.paid ? "text-bs-green-ink" : "text-bs-red-ink",
                    )}
                  >
                    {row.paid
                      ? `Lunas${row.paidAt ? ` · ditandai ${formatDay(row.paidAt)}` : ""}`
                      : "Belum lunas"}
                  </p>
                </div>
                <ActionForm
                  action={setPayment}
                  resetOnSuccess={false}
                  className="shrink-0 text-right"
                >
                  <input type="hidden" name="studentId" value={row.id} />
                  <input type="hidden" name="period" value={month} />
                  <input type="hidden" name="paid" value={String(!row.paid)} />
                  <FormSubmit
                    variant={row.paid ? "ghost" : "outline"}
                    className="h-10"
                    pendingLabel="Menyimpan…"
                    aria-label={
                      row.paid
                        ? `Batalkan lunas ${row.name}`
                        : `Tandai ${row.name} lunas`
                    }
                  >
                    {row.paid ? "Batalkan" : "Tandai lunas"}
                  </FormSubmit>
                </ActionForm>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
