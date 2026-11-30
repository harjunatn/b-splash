import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  EmptyState,
  PageHeading,
  Panel,
  PanelsSkeleton,
} from "@/components/page-parts";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth";
import { isMonthString, monthRange, todayInJakarta } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Rekap absensi" };

type Props = PageProps<"/admin/absensi">;

export default function AdminAttendancePage({ searchParams }: Props) {
  return (
    <>
      <PageHeading
        title="Rekap absensi"
        description="Jumlah kehadiran tiap murid per bulan."
      />
      <Suspense fallback={<PanelsSkeleton count={2} />}>
        <Recap searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Recap({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  await requireRole("admin");

  const month = isMonthString(params.bulan)
    ? params.bulan
    : todayInJakarta().slice(0, 7);
  const range = monthRange(month);

  const supabase = await createClient();
  const { data: rows, error } = await supabase.rpc("attendance_recap", {
    p_from: range.from,
    p_to: range.to,
  });

  const monthNav = (
    <nav
      aria-label="Pilih bulan"
      className="flex items-center justify-between gap-3"
    >
      <Link
        href={`/admin/absensi?bulan=${range.previous}`}
        className={buttonVariants({ variant: "outline", className: "h-10" })}
      >
        ← Sebelumnya
      </Link>
      <h2 className="text-lg font-semibold">{range.label}</h2>
      <Link
        href={`/admin/absensi?bulan=${range.next}`}
        className={buttonVariants({ variant: "outline", className: "h-10" })}
      >
        Berikutnya →
      </Link>
    </nav>
  );

  if (error) {
    return (
      <div className="space-y-4">
        {monthNav}
        <EmptyState>Rekap tidak bisa dimuat. Coba muat ulang.</EmptyState>
      </div>
    );
  }

  const total = rows.reduce(
    (sum, row) => ({
      attended: sum.attended + row.attended,
      missed: sum.missed + row.missed,
      unmarked: sum.unmarked + row.unmarked,
    }),
    { attended: 0, missed: 0, unmarked: 0 },
  );

  return (
    <div className="space-y-4">
      {monthNav}

      {rows.length === 0 ? (
        <EmptyState>Tidak ada pertemuan di bulan ini.</EmptyState>
      ) : (
        <Panel className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <caption className="sr-only">
              Rekap absensi {range.label} per murid
            </caption>
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  Murid
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                  Hadir
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                  Tidak hadir
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                  Belum dicatat
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <tr key={row.student_id}>
                  <th scope="row" className="px-4 py-2.5 text-left font-semibold">
                    {row.student_name}
                  </th>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {row.attended}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {row.missed}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
                    {row.unmarked}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t font-semibold">
                <th scope="row" className="px-4 py-2.5 text-left">
                  Total ({rows.length} murid)
                </th>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {total.attended}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {total.missed}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {total.unmarked}
                </td>
              </tr>
            </tfoot>
          </table>
        </Panel>
      )}

      <p className="text-sm text-muted-foreground">
        &quot;Belum dicatat&quot; adalah pertemuan yang belum berlangsung, atau
        yang belum ditutup oleh proses malam hari.
      </p>
    </div>
  );
}
