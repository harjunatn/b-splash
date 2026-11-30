import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, FormSubmit } from "@/components/action-form";
import { Notice } from "@/components/auth/auth-card";
import {
  EmptyState,
  PageHeading,
  Panel,
  PanelsSkeleton,
} from "@/components/page-parts";
import { WaButton } from "@/components/wa-button";
import {
  requestReschedule,
  withdrawReschedule,
} from "@/lib/actions/reschedule";
import { requireRole } from "@/lib/auth";
import { formatDateLong, todayInJakarta } from "@/lib/dates";
import { adminWhatsApp } from "@/lib/env";
import { formatSessionTime, genderLabel } from "@/lib/format";
import { isGuid } from "@/lib/qr";
import { groupBy } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pindah jadwal" };

type Props = PageProps<"/reschedule/[bookingId]">;

export default function ReschedulePage({ params }: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton count={3} />}>
      <ReschedulePanel params={params} />
    </Suspense>
  );
}

function sessionLabel(session: {
  session_date: string;
  start_time: string;
  coaches: { name: string };
}) {
  return `${formatDateLong(session.session_date)}, ${formatSessionTime(session.start_time)} (${session.coaches.name})`;
}

async function ReschedulePanel({ params }: Pick<Props, "params">) {
  const { bookingId } = await params;
  await requireRole("parent");

  const back = (
    <Link
      href="/jadwal"
      className="mb-3 inline-block text-sm font-semibold text-primary"
    >
      ← Jadwal
    </Link>
  );

  // RLS memastikan hanya booking anak dari akun ini yang bisa dibuka.
  const supabase = await createClient();
  const { data: booking } = isGuid(bookingId)
    ? await supabase
        .from("bookings")
        .select(
          "id, status, students(name), sessions(session_date, start_time, status, cancel_reason, coaches(name))",
        )
        .eq("id", bookingId)
        .maybeSingle()
    : { data: null };

  if (!booking) {
    return (
      <>
        {back}
        <EmptyState>Pertemuan tidak ditemukan.</EmptyState>
      </>
    );
  }

  const { data: requests } = await supabase
    .from("reschedule_requests")
    .select(
      "id, status, note, to_session:sessions!reschedule_requests_to_session_id_fkey(session_date, start_time, coaches(name))",
    )
    .eq("from_booking_id", booking.id)
    .order("created_at", { ascending: false });

  const today = todayInJakarta();
  const student = booking.students.name;
  const fromLabel = sessionLabel(booking.sessions);
  const cancelled = booking.status === "cancelled";
  const pending = requests?.find((r) => r.status === "pending");
  const approved = requests?.find((r) => r.status === "approved");
  const latest = requests?.[0];

  const heading = (
    <PageHeading
      title={cancelled ? "Pilih jadwal pengganti" : "Pindah jadwal"}
      description={`${student} · ${fromLabel}`}
    />
  );

  if (pending) {
    const toLabel = sessionLabel(pending.to_session);
    return (
      <>
        {back}
        {heading}
        <Panel className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Menunggu persetujuan admin</h2>
            <p className="text-sm text-muted-foreground">
              Kursi di sesi tujuan sudah ditahan untuk {student}. Jadwal baru
              berlaku setelah admin menyetujui.
            </p>
          </div>
          <dl className="space-y-2 rounded-xl bg-secondary p-4 text-sm">
            <div>
              <dt className="text-muted-foreground">Dari</dt>
              <dd className="font-semibold">{fromLabel}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Ke</dt>
              <dd className="font-semibold">{toLabel}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-2">
            <WaButton
              className="h-10"
              phone={adminWhatsApp}
              text={`Halo Admin B-Splash, saya mengajukan pindah jadwal ${student}. Dari ${fromLabel} ke ${toLabel}. Mohon dicek di aplikasi.`}
            >
              Kabari admin via WA
            </WaButton>
            <ActionForm
              action={withdrawReschedule}
              resetOnSuccess={false}
              confirmMessage="Batalkan pengajuan ini? Kursi yang ditahan akan dilepas."
            >
              <input type="hidden" name="requestId" value={pending.id} />
              <FormSubmit
                variant="outline"
                className="h-10"
                pendingLabel="Membatalkan…"
              >
                Batalkan pengajuan
              </FormSubmit>
            </ActionForm>
          </div>
        </Panel>
      </>
    );
  }

  if (approved) {
    return (
      <>
        {back}
        {heading}
        <Notice tone="success">
          Sudah disetujui. {student} pindah ke {sessionLabel(approved.to_session)}.
        </Notice>
      </>
    );
  }

  const tooLate =
    booking.status === "booked" && booking.sessions.session_date <= today;
  if (tooLate || (booking.status !== "booked" && !cancelled)) {
    return (
      <>
        {back}
        {heading}
        <Notice>
          {tooLate
            ? "Pindah jadwal paling lambat sehari sebelum sesi, jadi pertemuan ini sudah tidak bisa dipindah."
            : "Pertemuan ini tidak bisa dipindah."}
        </Notice>
      </>
    );
  }

  const { data: options, error } = await supabase.rpc("reschedule_options", {
    p_booking_id: booking.id,
  });

  return (
    <>
      {back}
      {heading}
      <div className="space-y-5">
        {cancelled ? (
          <Notice>
            Sesi ini dibatalkan B-Splash
            {booking.sessions.cancel_reason
              ? ` (${booking.sessions.cancel_reason})`
              : ""}
            . Pilih satu sesi pengganti di bawah.
          </Notice>
        ) : null}
        {latest?.status === "rejected" ? (
          <Notice tone="error">
            Pengajuan sebelumnya ditolak
            {latest.note ? `: ${latest.note}` : "."} Kamu bisa memilih sesi lain.
          </Notice>
        ) : null}

        <p className="text-sm text-muted-foreground">
          Coach bebas dipilih. Yang tampil adalah sesi yang masih punya kursi,
          dari besok sampai 14 hari setelah sesi asal. Pindah jadwal perlu
          disetujui admin.
        </p>

        {error ? (
          <EmptyState>Pilihan sesi tidak bisa dimuat. Coba muat ulang.</EmptyState>
        ) : options.length === 0 ? (
          <EmptyState>
            Tidak ada sesi pengganti yang tersedia. Hubungi admin B-Splash.
          </EmptyState>
        ) : (
          groupBy(options, (option) => option.session_date).map(
            ([date, dayOptions]) => (
              <section
                key={date}
                aria-labelledby={`option-${date}`}
                className="space-y-3"
              >
                <h2 id={`option-${date}`} className="text-lg font-semibold">
                  {formatDateLong(date)}
                </h2>
                <Panel className="p-0">
                  <ul className="divide-y">
                    {dayOptions.map((option) => (
                      <li
                        key={option.session_id}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold">
                            {formatSessionTime(option.start_time)} · {option.coach_name}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {genderLabel(option.coach_gender)} · sisa{" "}
                            {option.seats_left} kursi
                          </p>
                        </div>
                        <ActionForm
                          action={requestReschedule}
                          resetOnSuccess={false}
                          className="shrink-0 text-right"
                          confirmMessage={`Ajukan pindah ke ${formatDateLong(date)}, ${formatSessionTime(option.start_time)} dengan ${option.coach_name}?`}
                        >
                          <input type="hidden" name="bookingId" value={booking.id} />
                          <input
                            type="hidden"
                            name="targetSessionId"
                            value={option.session_id}
                          />
                          <FormSubmit
                            variant="outline"
                            className="h-10"
                            pendingLabel="Mengajukan…"
                            aria-label={`Pilih ${formatDateLong(date)}, ${formatSessionTime(option.start_time)} dengan ${option.coach_name}`}
                          >
                            Pilih
                          </FormSubmit>
                        </ActionForm>
                      </li>
                    ))}
                  </ul>
                </Panel>
              </section>
            ),
          )
        )}
      </div>
    </>
  );
}
