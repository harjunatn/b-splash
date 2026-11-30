import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { Suspense } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { EmptyState, Panel, PanelsSkeleton } from "@/components/page-parts";
import { PrintButton } from "@/components/print-button";
import { Badge } from "@/components/ui/badge";
import { requireRole } from "@/lib/auth";
import { formatDateLong, todayInJakarta } from "@/lib/dates";
import { formatSessionTime } from "@/lib/format";
import { isGuid, qrValue } from "@/lib/qr";
import type { BookingStatus } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Kartu QR" };

type Props = PageProps<"/anak/[id]">;

export default function ChildPage({ params }: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton count={2} />}>
      <ChildCard params={params} />
    </Suspense>
  );
}

function historyLabel(status: BookingStatus, sessionCancelled: boolean) {
  if (sessionCancelled || status === "cancelled") {
    return { text: "Sesi dibatalkan", className: "text-muted-foreground" };
  }
  switch (status) {
    case "attended":
      return { text: "Hadir", className: "text-bs-green-ink" };
    case "missed":
      return { text: "Tidak hadir", className: "text-bs-red-ink" };
    case "moved":
      return { text: "Dipindah", className: "text-muted-foreground" };
    default:
      return { text: "Belum dicatat", className: "text-muted-foreground" };
  }
}

async function ChildCard({ params }: Pick<Props, "params">) {
  const { id } = await params;
  await requireRole("parent");

  const back = (
    <Link
      href="/"
      className="mb-3 inline-block text-sm font-semibold text-primary print:hidden"
    >
      ← Anak saya
    </Link>
  );

  // RLS memastikan hanya anak dari akun ini yang bisa dibuka.
  const supabase = await createClient();
  const today = todayInJakarta();
  const [student, history] = isGuid(id)
    ? await Promise.all([
        supabase
          .from("students")
          .select("id, name, qr_token")
          .eq("id", id)
          .maybeSingle(),
        supabase
          .from("bookings")
          .select(
            "id, status, sessions!inner(session_date, start_time, status, coaches(name))",
          )
          .eq("student_id", id)
          .lte("sessions.session_date", today)
          .limit(200),
      ])
    : [{ data: null }, { data: null }];

  if (!student.data) {
    return (
      <>
        {back}
        <EmptyState>Data anak tidak ditemukan.</EmptyState>
      </>
    );
  }

  const qrSvg = await QRCode.toString(qrValue(student.data.qr_token), {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 2,
  });

  const rows = [...(history.data ?? [])].sort(
    (a, b) =>
      b.sessions.session_date.localeCompare(a.sessions.session_date) ||
      b.sessions.start_time.localeCompare(a.sessions.start_time),
  );
  const attended = rows.filter((row) => row.status === "attended").length;
  const missed = rows.filter((row) => row.status === "missed").length;

  return (
    <>
      {back}
      <div className="space-y-6">
        <Panel className="flex flex-col items-center gap-4 text-center">
          <Wordmark size="sm" />
          <h1 className="text-2xl font-semibold">{student.data.name}</h1>
          <div
            role="img"
            aria-label={`Kode QR absensi ${student.data.name}`}
            className="w-full max-w-64 rounded-xl bg-white p-2 ring-1 ring-foreground/10 [&_svg]:h-auto [&_svg]:w-full"
            // SVG dibuat di server oleh pustaka qrcode dari token milik anak ini.
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <p className="text-sm text-muted-foreground">
            Tunjukkan QR ini ke coach saat datang. Naikkan kecerahan layar kalau
            sulit terbaca.
          </p>
          <PrintButton label="Cetak kartu" />
        </Panel>

        <section aria-labelledby="history-heading" className="space-y-3 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="history-heading" className="text-lg font-semibold">
              Riwayat kehadiran
            </h2>
            {rows.length > 0 ? (
              <div className="flex gap-2">
                <Badge variant="secondary">{attended} hadir</Badge>
                <Badge variant="secondary">{missed} tidak hadir</Badge>
              </div>
            ) : null}
          </div>

          {rows.length === 0 ? (
            <EmptyState>Belum ada pertemuan yang sudah berjalan.</EmptyState>
          ) : (
            <Panel className="p-0">
              <ul className="divide-y">
                {rows.map((row) => {
                  const label = historyLabel(
                    row.status,
                    row.sessions.status === "cancelled",
                  );
                  return (
                    <li
                      key={row.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {formatDateLong(row.sessions.session_date)}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {formatSessionTime(row.sessions.start_time)} ·{" "}
                          {row.sessions.coaches.name}
                        </p>
                      </div>
                      <span className={`text-sm font-semibold ${label.className}`}>
                        {label.text}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
        </section>
      </div>
    </>
  );
}
